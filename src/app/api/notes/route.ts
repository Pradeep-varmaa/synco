import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getCurrentUser } from '@/lib/current-user';
import { DUMMY_NOTES } from '@/lib/dummy-data';

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  category: string;
  isPinned: boolean;
  color?: string;
  teamId?: string;
  teamName?: string;
  createdAt: string;
}

export async function GET(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json([]);
  }

  const { searchParams } = new URL(req.url);
  const teamIdParam = searchParams.get('teamId');

  try {
    let sql = 'SELECT * FROM notes WHERE (user_id::text = $1 OR team_id IS NOT NULL)';
    const params: (string | null)[] = [currentUser.id];

    if (teamIdParam && teamIdParam !== 'ALL') {
      sql = 'SELECT * FROM notes WHERE team_id::text = $2 OR (user_id::text = $1 AND team_id IS NULL)';
      params.push(teamIdParam);
    }

    sql += ' ORDER BY is_pinned DESC, created_at DESC';

    const res = await query(sql, params);

    if (res) {
      const formatted: NoteItem[] = res.rows.map((r) => ({
        id: String(r.id),
        title: r.title,
        content: r.content || '',
        category: r.category || 'General',
        isPinned: Boolean(r.is_pinned),
        color: r.color || '#ffffff',
        teamId: r.team_id,
        teamName: r.team_name,
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at || '',
      }));
      return NextResponse.json(formatted);
    }
  } catch (e) {
    console.error('Database query for notes failed:', e);
  }

  // Fallback to runtime notes
  let userNotes = DUMMY_NOTES.filter(
    (n) => n.userId === currentUser.id || Boolean(n.teamId)
  );

  if (teamIdParam && teamIdParam !== 'ALL') {
    userNotes = userNotes.filter((n) => n.teamId === teamIdParam || !n.teamId);
  }

  return NextResponse.json(userNotes);
}

export async function POST(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { title, content, category, isPinned, color, teamId, teamName } = body;

    const noteColor = color || '#ffffff';

    const dbRes = await query(
      `INSERT INTO notes (user_id, title, content, category, is_pinned, color, team_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [currentUser.id, title || 'Untitled Note', content || '', category || 'General', Boolean(isPinned), noteColor, teamId || null]
    );

    if (dbRes && dbRes.rows.length > 0) {
      const r = dbRes.rows[0];
      return NextResponse.json({
        success: true,
        note: {
          id: String(r.id),
          title: r.title,
          content: r.content,
          category: r.category,
          isPinned: r.is_pinned,
          color: r.color,
          teamId: r.team_id,
          teamName,
          createdAt: r.created_at,
        },
      });
    }

    const newDummyNote = {
      id: `note-${Date.now()}`,
      userId: currentUser.id,
      title: title || 'Untitled Note',
      content: content || '',
      category: category || 'General',
      isPinned: Boolean(isPinned),
      color: noteColor,
      teamId,
      teamName,
      createdAt: new Date().toISOString(),
    };
    DUMMY_NOTES.unshift(newDummyNote);

    return NextResponse.json({
      success: true,
      note: newDummyNote,
    });
  } catch (e) {
    console.error('Failed to create note:', e);
    return NextResponse.json({ error: 'Failed to create note' }, { status: 500 });
  }
}
