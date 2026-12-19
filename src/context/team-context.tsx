'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export interface Team {
  id: string;
  externalId?: string;
  name: string;
  slug: string;
  description?: string;
  leadUserId?: string;
  leadName?: string;
  source: 'manual' | 'external_api' | 'scim';
  status: string;
  memberCount: number;
  members?: {
    userId: string;
    name: string;
    email: string;
    role: string;
    avatar?: string;
  }[];
  createdAt?: string;
  updatedAt?: string;
}

interface TeamContextType {
  teams: Team[];
  activeTeamId: string; // 'ALL' or specific team id
  activeTeam: Team | null;
  setActiveTeamId: (id: string) => void;
  isLoading: boolean;
  refreshTeams: () => Promise<void>;
}

const TeamContext = createContext<TeamContextType | undefined>(undefined);

export function TeamProvider({ children }: { children: React.ReactNode }) {
  const [teams, setTeams] = useState<Team[]>([]);
  const [activeTeamId, setActiveTeamIdState] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshTeams = useCallback(async () => {
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/login')) {
      setIsLoading(false);
      return;
    }
    try {
      const res = await fetch('/api/teams');
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = await res.json();
        if (data.teams && Array.isArray(data.teams)) {
          setTeams(data.teams);
        }
      }
    } catch (err) {
      console.error('Failed to load teams:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // Load persisted team preference if exists
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('synco_active_team_id');
      if (saved) {
        setActiveTeamIdState(saved);
      }
    }
    refreshTeams();
  }, [refreshTeams]);

  const setActiveTeamId = (id: string) => {
    setActiveTeamIdState(id);
    if (typeof window !== 'undefined') {
      localStorage.setItem('synco_active_team_id', id);
    }
  };

  const activeTeam = activeTeamId === 'ALL' ? null : teams.find((t) => t.id === activeTeamId) || null;

  return (
    <TeamContext.Provider
      value={{
        teams,
        activeTeamId,
        activeTeam,
        setActiveTeamId,
        isLoading,
        refreshTeams,
      }}
    >
      {children}
    </TeamContext.Provider>
  );
}

export function useTeam() {
  const context = useContext(TeamContext);
  if (!context) {
    throw new Error('useTeam must be used within a TeamProvider');
  }
  return context;
}
