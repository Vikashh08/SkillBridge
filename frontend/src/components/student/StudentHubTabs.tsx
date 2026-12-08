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
  User,
} from 'lucide-react';

export type StudentHubKey = 'profile' | 'skills' | 'portfolio' | 'career';

interface TabDef {
  label: string;
  to: string;
  icon: React.ReactNode;
}

const HUB_TABS: Record<StudentHubKey, TabDef[]> = {
  profile: [
    { label: 'Overview', to: '/student/profile', icon: <User className="h-3.5 w-3.5" /> },
    { label: 'Academics', to: '/student/academics', icon: <GraduationCap className="h-3.5 w-3.5" /> },
    { label: 'Career Goals', to: '/student/career-preferences', icon: <Target className="h-3.5 w-3.5" /> },
  ],
  skills: [
    { label: 'My Skills', to: '/student/skills', icon: <Sparkles className="h-3.5 w-3.5" /> },
    { label: 'Verify Skills', to: '/student/verification', icon: <Award className="h-3.5 w-3.5" /> },
  ],
  portfolio: [
    { label: 'Projects', to: '/student/projects', icon: <FolderGit2 className="h-3.5 w-3.5" /> },
    { label: 'Resumes & AI', to: '/student/resumes', icon: <FileText className="h-3.5 w-3.5" /> },
    { label: 'Certs & Awards', to: '/student/certifications', icon: <BadgeCheck className="h-3.5 w-3.5" /> },
  ],
  career: [
    { label: 'Jobs', to: '/student/jobs', icon: <Briefcase className="h-3.5 w-3.5" /> },
    { label: 'Skill Gap', to: '/student/skill-gap', icon: <Compass className="h-3.5 w-3.5" /> },
    { label: 'Learning Plan', to: '/student/roadmap', icon: <Map className="h-3.5 w-3.5" /> },
  ],
};

export function StudentHubTabs({ hub }: { hub: StudentHubKey }) {
  const tabs = HUB_TABS[hub];
  return (
    <div className="mb-6 no-print">
      <div className="inline-flex flex-wrap gap-1 rounded-2xl bg-slate-200/60 p-1">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                isActive
                  ? 'bg-white text-[#10243A] shadow-sm'
                  : 'text-slate-600 hover:text-[#10243A]'
              }`
            }
          >
            {tab.icon}
            <span>{tab.label}</span>
          </NavLink>
        ))}
      </div>
    </div>
  );
}
