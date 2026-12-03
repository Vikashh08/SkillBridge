import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';

describe('SkillBridge Frontend', () => {
  it('renders the Landing Page hero and four role cards', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          counts: { published_jobs: 4, onet_skills: 14, onet_occupations: 5, mapped_courses: 3 },
          topDemandedSkills: [],
          featuredOpportunities: [],
        }),
      }),
    );

    render(<App />);
    expect(
      await screen.findByText('Bridge the Gap Between Education and Industry.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Students')).toBeInTheDocument();
    expect(screen.getByText('Industry')).toBeInTheDocument();
    expect(screen.getByText('Academicians')).toBeInTheDocument();
    expect(screen.getByText('Institutions')).toBeInTheDocument();
  });
});
