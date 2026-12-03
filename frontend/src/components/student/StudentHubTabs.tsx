import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Award,
  BadgeCheck,
  Briefcase,
  Compass,
  FileText,
  FolderGit2,
  GraduationCap,
  Map,
  Sparkles,
  Target,
  Trophy,
  UserCheck,
} from 'lucide-react';

export type StudentHubKey = 'profile' | 'skills' | 'portfolio' | 'career';

interface TabDef {
  label: string;
  to: string;
  icon: React.ReactNode;
}

const HUB_TABS: Record<StudentHubKey, TabDef[]> = {
  profile: [
    { label: 'Personal Profile', to: '/student/profile', icon: <UserCheck className="h-4 w-4" /> },
    { label: 'Academic Details', to: '/student/academics', icon: <GraduationCap className="h-4 w-4" /> },
    { label: 'Career Goals', to: '/student/career-preferences', icon: <Target className="h-4 w-4" /> },
  ],
  skills: [
    { label: 'My Skills', to: '/student/skills', icon: <Sparkles className="h-4 w-4" /> },
    { label: 'Skill Verification', to: '/student/verification', icon: <Award className="h-4 w-4" /> },
  ],
  portfolio: [
    { label: 'Resumes', to: '/student/resumes', icon: <FileText className="h-4 w-4" /> },
    { label: 'Projects', to: '/student/projects', icon: <FolderGit2 className="h-4 w-4" /> },
    { label: 'Certifications', to: '/student/certifications', icon: <BadgeCheck className="h-4 w-4" /> },
    { label: 'Achievements', to: '/student/achievements', icon: <Trophy className="h-4 w-4" /> },
  ],
  career: [
    { label: 'Jobs & Internships', to: '/student/jobs', icon: <Briefcase className="h-4 w-4" /> },
    { label: 'Skill Gap Analysis', to: '/student/skill-gap', icon: <Compass className="h-4 w-4" /> },
    { label: 'Learning Roadmap', to: '/student/roadmap', icon: <Map className="h-4 w-4" /> },
  ],
};

export function StudentHubTabs({ hub }: { hub: StudentHubKey }) {
  const tabs = HUB_TABS[hub];
  return (
    <div className="mb-6 border-b border-slate-200 no-print">
      <nav className="flex flex-wrap gap-1 -mb-px" aria-label="Section tabs">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
                isActive
                  ? 'border-[#2767B5] text-[#2767B5]'
                  : 'border-transparent text-slate-500 hover:text-[#12203A] hover:border-slate-300'
              }`
            }
          >
            {tab.icon}
            <span>{tab.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
