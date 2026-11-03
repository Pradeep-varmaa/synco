'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { ChevronDown, Check, Building2, Users, ExternalLink, Plus } from 'lucide-react';
import { useTeam } from '@/context/team-context';
import styles from './team-switcher.module.css';

export default function TeamSwitcher() {
  const { teams, activeTeam, activeTeamId, setActiveTeamId } = useTeam();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (teamId: string) => {
    setActiveTeamId(teamId);
    setIsOpen(false);
  };

  const displayName = activeTeam ? activeTeam.name : 'All Teams';

  return (
    <div className={styles.switcherContainer} ref={containerRef}>
      <button
        type="button"
        className={styles.triggerButton}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
      >
        <div className={styles.teamIconWrapper}>
          {activeTeam ? activeTeam.name.slice(0, 1).toUpperCase() : <Building2 size={13} />}
        </div>
        <span className={styles.teamNameText} title={displayName}>
          {displayName}
        </span>
        <ChevronDown
          size={14}
          className={`${styles.chevronIcon} ${isOpen ? styles.chevronOpen : ''}`}
        />
      </button>

      {isOpen && (
        <div className={styles.dropdownMenu}>
          <div className={styles.dropdownHeader}>
            <span className={styles.dropdownTitle}>Workspace Scope</span>
            <span className={styles.dropdownSub}>Switch team or company view</span>
          </div>

          <div className={styles.teamsList}>
            {/* All Teams option */}
            <button
              type="button"
              className={`${styles.teamOption} ${activeTeamId === 'ALL' ? styles.teamOptionActive : ''}`}
              onClick={() => handleSelect('ALL')}
            >
              <div className={styles.teamInfoCol}>
                <div
                  className={styles.teamIconWrapper}
                  style={{ background: '#475569' }}
                >
                  <Building2 size={13} />
                </div>
                <div>
                  <span className={styles.teamLabel}>All Teams</span>
                  <span className={styles.teamSubtext}>Company-wide view</span>
                </div>
              </div>
              {activeTeamId === 'ALL' && <Check size={16} color="#0c8388" />}
            </button>

            {/* Individual Teams */}
            {teams.map((t) => {
              const isSelected = activeTeamId === t.id;
              const isExternal = t.source === 'external_api' || Boolean(t.externalId);

              return (
                <button
                  key={t.id}
                  type="button"
                  className={`${styles.teamOption} ${isSelected ? styles.teamOptionActive : ''}`}
                  onClick={() => handleSelect(t.id)}
                >
                  <div className={styles.teamInfoCol}>
                    <div className={styles.teamIconWrapper}>
                      {t.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <span className={styles.teamLabel} title={t.name}>
                        {t.name}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                        <span className={styles.teamSubtext}>
                          {t.memberCount || t.members?.length || 0} members
                        </span>
                        {isExternal ? (
                          <span className={`${styles.teamBadge} ${styles.badgeExternal}`}>
                            Synced
                          </span>
                        ) : (
                          <span className={`${styles.teamBadge} ${styles.badgeNative}`}>
                            Native
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {isSelected && <Check size={16} color="#0c8388" />}
                </button>
              );
            })}
          </div>

          <div className={styles.divider} />

          <Link
            href="/settings?tab=teams"
            className={styles.manageFooterBtn}
            onClick={() => setIsOpen(false)}
          >
            <Users size={14} />
            <span>Manage & Sync Teams</span>
          </Link>
        </div>
      )}
    </div>
  );
}
