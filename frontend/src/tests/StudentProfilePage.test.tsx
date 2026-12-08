import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { StudentProfilePage } from '../pages/student/StudentProfilePage';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'stu-1',
      email: 'vikashroy2333@gmail.com',
      fullName: 'Vikash Kumar',
      activeRole: 'student',
      roles: ['student'],
      status: 'active',
    },
    logout: vi.fn(),
    switchRole: vi.fn(),
    refreshMe: vi.fn(),
  }),
}));

describe('StudentProfilePage interactive buttons', () => {
  it('opens Edit Profile, Recruiter View, PDF, Copy Bio, Checklist, and Privacy controls cleanly', async () => {
    const printSpy = vi.fn();
    vi.stubGlobal('print', printSpy);
    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextSpy },
      configurable: true,
    });

    const bundleResponse = {
      profile: {
        id: 'stu-1',
        email: 'vikashroy2333@gmail.com',
        full_name: 'Vikash Kumar',
        phone: '',
        location: 'Bengaluru',
        avatar_url: '',
        institution_name: 'State University',
        linkedin_url: '',
        github_url: '',
        portfolio_url: '',
        education: 'B.S. in Computer Science',
        department: 'Computer Science',
        program: '',
        graduation_year: 2027,
        current_semester: 6,
        cgpa: null,
        interests: ['Systems'],
        career_goals: 'Building scalable apps.',
        headline: '',
        portfolio_visibility: 'private',
        visibility_settings: { showEmail: false, showCgpa: true },
      },
      profileCompletionPct: 56,
      completionChecklist: [
        { key: 'identity', label: 'Full name & contact details', completed: true, href: '/student/profile' },
        { key: 'headline', label: 'Headline', completed: false, href: '/student/profile' },
      ],
      history: [{ id: 'h1', changed_fields: ['headline'], summary: 'Updated headline', created_at: '2026-12-08T00:00:00Z' }],
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/students/me/profile') && init?.method === 'PUT') {
        return {
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => bundleResponse,
        };
      }
      if (url.endsWith('/api/students/me/profile-preview')) {
        return {
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            visibilityMode: 'private',
            preview: {
              fullName: 'Vikash Kumar',
              email: 'Hidden',
              skills: [],
              projects: [],
              certifications: [],
              achievements: [],
            },
          }),
        };
      }
      if (url.endsWith('/api/students/me')) {
        return { ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => bundleResponse };
      }
      if (url.includes('/api/notifications')) {
        return { ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ notifications: [], unreadCount: 0 }) };
      }
      return {
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          skills: [],
          projects: [],
          certifications: [],
          achievements: [],
          educationRecords: [],
          preferences: { target_roles: ['Full stack developer'], preferred_industries: [], preferred_locations: ['Bengaluru'], work_preference: 'hybrid' },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <StudentProfilePage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Vikash Kumar')).toBeInTheDocument();

    // 1. Copy Bio button
    fireEvent.click(screen.getByRole('button', { name: /Copy Bio/i }));
    await waitFor(() => expect(writeTextSpy).toHaveBeenCalledTimes(1));

    // 2. PDF button
    fireEvent.click(screen.getByRole('button', { name: /PDF/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);

    // 3. Recruiter View button opens modal
    fireEvent.click(screen.getByRole('button', { name: /Recruiter View/i }));
    expect(await screen.findByText(/Recruiter View Preview/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Recruiter View Preview/i).parentElement!.querySelector('button')!);

    // 4. Edit Profile drawer opens and saves
    fireEvent.click(screen.getByRole('button', { name: /Edit Profile/i }));
    expect(await screen.findByText('Edit Profile Details')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Save Profile Changes/i }));
    await waitFor(() =>
      expect(screen.getByText(/Profile updated and change history logged/i)).toBeInTheDocument(),
    );

    // 5. Checklist tab button
    fireEvent.click(screen.getByRole('button', { name: /View checklist/i }));
    expect(await screen.findByText(/Profile Readiness Checklist/i)).toBeInTheDocument();

    // 6. Privacy tab + scope switch
    fireEvent.click(screen.getByRole('button', { name: /Privacy & History/i }));
    fireEvent.click(await screen.findByRole('button', { name: /All Verified Recruiters/i }));
    await waitFor(() =>
      expect(screen.getByText(/Privacy & recruiter visibility preferences saved/i)).toBeInTheDocument(),
    );
  });
});
