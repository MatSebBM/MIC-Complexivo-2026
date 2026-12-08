import React, { useEffect, useId, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { RoleType } from '../types/auth';

export interface SectionTab {
  id?: string;
  label: string;
  content: React.ReactNode;
  icon?: string;
  badge?: React.ReactNode;
  allowedRoles?: RoleType[];
}

interface SectionTabsProps {
  sections: SectionTab[];
  param?: string;
  ariaLabel?: string;
  className?: string;
}

export function SectionTabs({ sections, param = 'tab', ariaLabel = 'Secciones', className = '' }: SectionTabsProps) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const id = useId();
  const userRoles = useMemo(
    () => (user ? Array.from(new Set(user.activeRole ? [user.activeRole, ...user.roles] : user.roles)) : []),
    [user],
  );
  const normalizedSections = useMemo(
    () =>
      sections.map((section, index) => ({
        ...section,
        id:
          section.id ??
          (section.label.startsWith('Versiones')
            ? 'versions'
            : `${section.label
                .split('(')[0]
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9áéíóúüñ]+/gi, '-') || 'section'}-${index}`),
      })),
    [sections],
  );
  const visibleSections = useMemo(
    () =>
      normalizedSections.filter(
        (section) => !section.allowedRoles || section.allowedRoles.some((role) => userRoles.includes(role)),
      ),
    [normalizedSections, userRoles],
  );

  const requested = searchParams.get(param);
  const currentIndex = Math.max(
    0,
    visibleSections.findIndex((section) => section.id === requested),
  );
  const activeId = visibleSections[currentIndex]?.id;

  useEffect(() => {
    if (!activeId || requested === activeId) return;
    const next = new URLSearchParams(searchParams);
    next.set(param, activeId);
    setSearchParams(next, { replace: true });
  }, [activeId, param, requested, searchParams, setSearchParams]);

  if (!visibleSections.length) return null;

  const activate = (tabId: string, replace = false) => {
    const next = new URLSearchParams(searchParams);
    next.set(param, tabId);
    setSearchParams(next, { replace });
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? visibleSections.length - 1
          : (currentIndex + (event.key === 'ArrowRight' ? 1 : -1) + visibleSections.length) % visibleSections.length;
    const nextId = visibleSections[nextIndex].id;
    activate(nextId);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  };

  return (
    <>
      <div
        className={`section-tabs ${className}`.trim()}
        role="tablist"
        aria-label={ariaLabel}
        onKeyDown={handleKeyDown}
      >
        {visibleSections.map((section, index) => (
          <button
            key={section.id}
            id={`${id}-tab-${section.id}`}
            aria-controls={`${id}-panel-${section.id}`}
            tabIndex={currentIndex === index ? 0 : -1}
            type="button"
            role="tab"
            aria-selected={currentIndex === index}
            className={currentIndex === index ? 'active' : ''}
            onClick={() => activate(section.id)}
          >
            {section.icon && <i className={`pi ${section.icon}`} aria-hidden="true" />}
            <span>{section.label}</span>
            {section.badge !== undefined && <span className="status-badge primary">{section.badge}</span>}
          </button>
        ))}
      </div>
      {visibleSections.map((section, index) => (
        <div
          key={section.id}
          id={`${id}-panel-${section.id}`}
          aria-labelledby={`${id}-tab-${section.id}`}
          role="tabpanel"
          hidden={currentIndex !== index}
        >
          {section.content}
        </div>
      ))}
    </>
  );
}
