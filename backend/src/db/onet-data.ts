export interface OnetOccupationSeed {
  socCode: string;
  title: string;
  description: string;
  jobZone: number;
  skills: Array<{ externalId: string; importance: number; level: number }>;
}

export interface OnetSkillSeed {
  externalId: string;
  name: string;
  description: string;
  category: 'technical' | 'soft' | 'domain' | 'tool';
  aliases: string[];
  resources: Array<{
    title: string;
    provider: string;
    url: string;
    resourceType: 'course' | 'article' | 'project' | 'documentation';
    difficulty: 'beginner' | 'intermediate' | 'advanced';
    estimatedHours: number;
  }>;
}

export const ONET_TAXONOMY_VERSION = '29.1';

export const ONET_SKILLS: OnetSkillSeed[] = [
  {
    externalId: '2.B.3.e',
    name: 'Programming',
    description: 'Writing computer programs for various purposes, including application backends and automation.',
    category: 'technical',
    aliases: ['software development', 'coding', 'python', 'typescript', 'javascript', 'java', 'node.js', 'fastapi'],
    resources: [
      {
        title: 'Full-Stack TypeScript & Node.js Foundations',
        provider: 'MDN & OpenCourseWare',
        url: 'https://developer.mozilla.org/en-US/docs/Learn',
        resourceType: 'documentation',
        difficulty: 'beginner',
        estimatedHours: 12,
      },
      {
        title: 'Clean Architecture in API Services',
        provider: 'SkillBridge Curated',
        url: 'https://fastapi.tiangolo.com/tutorial/',
        resourceType: 'course',
        difficulty: 'intermediate',
        estimatedHours: 8,
      },
    ],
  },
  {
    externalId: '2.B.3.b',
    name: 'Systems Analysis',
    description: 'Determining how a system should work and how changes in conditions, operations, and the environment affect outcomes.',
    category: 'technical',
    aliases: ['system design', 'api design', 'rest api', 'restful services', 'architecture', 'microservices'],
    resources: [
      {
        title: 'Designing RESTful Web APIs & Data Contracts',
        provider: 'REST API Tutorial',
        url: 'https://restfulapi.net/',
        resourceType: 'article',
        difficulty: 'intermediate',
        estimatedHours: 6,
      },
    ],
  },
  {
    externalId: '2.B.3.a',
    name: 'Operations Analysis',
    description: 'Analyzing needs and product requirements to create a design.',
    category: 'domain',
    aliases: ['requirements analysis', 'product requirements', 'technical specification', 'user stories'],
    resources: [
      {
        title: 'Translating Product Requirements to Engineering Specs',
        provider: 'Google Engineering Practices',
        url: 'https://google.github.io/eng-practices/',
        resourceType: 'documentation',
        difficulty: 'beginner',
        estimatedHours: 4,
      },
    ],
  },
  {
    externalId: '2.B.3.k',
    name: 'Quality Control Analysis',
    description: 'Conducting tests and inspections of products, services, or processes to evaluate quality or performance.',
    category: 'technical',
    aliases: ['automated testing', 'unit testing', 'integration testing', 'qa', 'pytest', 'vitest', 'jest', 'ci/cd'],
    resources: [
      {
        title: 'Automated Testing with Vitest & Pytest',
        provider: 'Vitest Docs',
        url: 'https://vitest.dev/guide/',
        resourceType: 'documentation',
        difficulty: 'intermediate',
        estimatedHours: 6,
      },
    ],
  },
  {
    externalId: '2.C.3.a',
    name: 'Computers and Electronics',
    description: 'Knowledge of circuit boards, processors, chips, electronic equipment, and computer hardware and software, including applications and programming.',
    category: 'technical',
    aliases: ['cloud infrastructure', 'linux', 'docker', 'containers', 'devops', 'kubernetes'],
    resources: [
      {
        title: 'Containers and Docker Compose Essentials',
        provider: 'Docker Docs',
        url: 'https://docs.docker.com/get-started/',
        resourceType: 'documentation',
        difficulty: 'beginner',
        estimatedHours: 5,
      },
    ],
  },
  {
    externalId: '4.A.2.a.4',
    name: 'Analyzing Data or Information',
    description: 'Identifying the underlying principles, reasons, or facts of information by breaking down information or data into separate parts.',
    category: 'technical',
    aliases: ['data analysis', 'sql', 'postgresql', 'data modeling', 'analytics', 'pandas', 'exploratory data analysis'],
    resources: [
      {
        title: 'PostgreSQL Relational Modeling & Indexing',
        provider: 'PostgreSQL Tutorial',
        url: 'https://www.postgresql.org/docs/current/tutorial.html',
        resourceType: 'documentation',
        difficulty: 'beginner',
        estimatedHours: 8,
      },
    ],
  },
  {
    externalId: '2.B.2.i',
    name: 'Complex Problem Solving',
    description: 'Identifying complex problems and reviewing related information to develop and evaluate options and implement solutions.',
    category: 'soft',
    aliases: ['problem solving', 'debugging', 'root cause analysis', 'algorithmic thinking'],
    resources: [
      {
        title: 'Structured Debugging & Root-Cause Analysis Lab',
        provider: 'MIT Missing Semester',
        url: 'https://missing.csail.mit.edu/',
        resourceType: 'course',
        difficulty: 'beginner',
        estimatedHours: 6,
      },
    ],
  },
  {
    externalId: '2.B.1.a',
    name: 'Active Listening',
    description: 'Giving full attention to what other people are saying, taking time to understand the points being made, and asking questions as appropriate.',
    category: 'soft',
    aliases: ['stakeholder communication', 'collaboration', 'teamwork', 'cross-functional communication'],
    resources: [
      {
        title: 'Technical Collaboration & Design Review Guide',
        provider: 'SkillBridge Curated',
        url: 'https://roadmap.sh/best-practices/code-review-pyramid',
        resourceType: 'article',
        difficulty: 'beginner',
        estimatedHours: 3,
      },
    ],
  },
  {
    externalId: '2.B.4.e',
    name: 'Judgment and Decision Making',
    description: 'Considering the relative costs and benefits of potential actions to choose the most appropriate one.',
    category: 'soft',
    aliases: ['technical trade-offs', 'decision making', 'architecture review', 'prioritization'],
    resources: [
      {
        title: 'Architecture Decision Records (ADRs) Workshop',
        provider: 'ADR GitHub',
        url: 'https://adr.github.io/',
        resourceType: 'article',
        difficulty: 'intermediate',
        estimatedHours: 3,
      },
    ],
  },
  {
    externalId: '4.A.2.b.2',
    name: 'Thinking Creatively',
    description: 'Developing, designing, or creating new applications, ideas, relationships, systems, or products, including artistic contributions.',
    category: 'soft',
    aliases: ['ui/ux design', 'frontend design', 'react', 'tailwind css', 'responsive design', 'prototyping'],
    resources: [
      {
        title: 'Accessible React & Tailwind Dashboard Patterns',
        provider: 'React Docs',
        url: 'https://react.dev/learn',
        resourceType: 'documentation',
        difficulty: 'beginner',
        estimatedHours: 10,
      },
    ],
  },
  {
    externalId: '4.A.3.b.1',
    name: 'Interacting With Computers',
    description: 'Using computers and computer systems (including hardware and software) to program, write software, set up functions, enter data, or process information.',
    category: 'tool',
    aliases: ['git', 'version control', 'github', 'cli', 'developer tooling'],
    resources: [
      {
        title: 'Git Branching, Rebasing & Collaborative Workflows',
        provider: 'Pro Git',
        url: 'https://git-scm.com/book/en/v2',
        resourceType: 'documentation',
        difficulty: 'beginner',
        estimatedHours: 4,
      },
    ],
  },
  {
    externalId: '2.C.4.a',
    name: 'Mathematics',
    description: 'Knowledge of arithmetic, algebra, geometry, calculus, statistics, and their applications.',
    category: 'domain',
    aliases: ['statistics', 'linear algebra', 'machine learning', 'nlp', 'embeddings', 'cosine similarity', 'ai/ml'],
    resources: [
      {
        title: 'Linear Algebra & Vector Similarity for NLP',
        provider: '3Blue1Brown / Scikit-Learn',
        url: 'https://scikit-learn.org/stable/modules/metrics.html#cosine-similarity',
        resourceType: 'article',
        difficulty: 'intermediate',
        estimatedHours: 6,
      },
    ],
  },
  {
    externalId: '2.C.9.a',
    name: 'Security & Access Control',
    description: 'Knowledge of relevant equipment, policies, procedures, and strategies to promote effective local, state, or national security operations for the protection of people, data, and systems.',
    category: 'technical',
    aliases: ['cybersecurity', 'oauth 2.0', 'openid connect', 'oidc', 'rbac', 'owasp', 'authentication', 'authorization'],
    resources: [
      {
        title: 'OWASP Access Control & OAuth 2.0 Cheat Sheet',
        provider: 'OWASP',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html',
        resourceType: 'documentation',
        difficulty: 'intermediate',
        estimatedHours: 5,
      },
    ],
  },
  {
    externalId: '2.B.1.c',
    name: 'Persuasion and Communication',
    description: 'Communicating effectively with technical and non-technical audiences in writing and presentations.',
    category: 'soft',
    aliases: ['technical writing', 'documentation', 'presentation', 'reporting'],
    resources: [
      {
        title: 'Technical Writing for Engineers',
        provider: 'Google Developers',
        url: 'https://developers.google.com/tech-writing',
        resourceType: 'course',
        difficulty: 'beginner',
        estimatedHours: 4,
      },
    ],
  },
];

export const ONET_OCCUPATIONS: OnetOccupationSeed[] = [
  {
    socCode: '15-1252.00',
    title: 'Software Developers',
    description: 'Research, design, and develop computer and application software or specialized utility programs. Analyze user needs and develop software solutions.',
    jobZone: 4,
    skills: [
      { externalId: '2.B.3.e', importance: 4.8, level: 5.0 },
      { externalId: '2.B.3.b', importance: 4.4, level: 4.5 },
      { externalId: '2.B.3.k', importance: 4.2, level: 4.2 },
      { externalId: '2.B.2.i', importance: 4.5, level: 4.6 },
      { externalId: '4.A.2.a.4', importance: 4.0, level: 4.0 },
      { externalId: '2.C.9.a', importance: 3.9, level: 3.8 },
      { externalId: '4.A.3.b.1', importance: 4.6, level: 4.4 },
      { externalId: '2.B.1.a', importance: 4.0, level: 4.0 },
    ],
  },
  {
    socCode: '15-2051.00',
    title: 'Data Scientists',
    description: 'Develop and implement a set of techniques or analytics applications to transform raw data into meaningful information using data-oriented programming languages and visualization software.',
    jobZone: 4,
    skills: [
      { externalId: '4.A.2.a.4', importance: 4.9, level: 5.0 },
      { externalId: '2.C.4.a', importance: 4.7, level: 4.8 },
      { externalId: '2.B.3.e', importance: 4.4, level: 4.3 },
      { externalId: '2.B.2.i', importance: 4.5, level: 4.5 },
      { externalId: '2.B.3.k', importance: 3.8, level: 3.8 },
      { externalId: '2.B.1.c', importance: 4.1, level: 4.0 },
    ],
  },
  {
    socCode: '15-1255.00',
    title: 'Web and Digital Interface Designers',
    description: 'Design digital user interfaces or websites. Develop and test layouts, interfaces, functionality, and navigation menus to ensure compatibility and usability across browsers or devices.',
    jobZone: 4,
    skills: [
      { externalId: '4.A.2.b.2', importance: 4.7, level: 4.6 },
      { externalId: '2.B.3.e', importance: 4.2, level: 4.0 },
      { externalId: '2.B.3.a', importance: 4.1, level: 4.0 },
      { externalId: '2.B.1.a', importance: 4.2, level: 4.1 },
      { externalId: '2.B.3.k', importance: 3.7, level: 3.6 },
    ],
  },
  {
    socCode: '15-1212.00',
    title: 'Information Security Analysts',
    description: 'Plan, implement, upgrade, or monitor security measures for the protection of computer networks and information.',
    jobZone: 4,
    skills: [
      { externalId: '2.C.9.a', importance: 4.9, level: 5.0 },
      { externalId: '2.B.3.b', importance: 4.4, level: 4.4 },
      { externalId: '2.C.3.a', importance: 4.3, level: 4.3 },
      { externalId: '2.B.2.i', importance: 4.5, level: 4.5 },
      { externalId: '2.B.4.e', importance: 4.2, level: 4.2 },
    ],
  },
  {
    socCode: '15-1244.00',
    title: 'Network and Computer Systems Administrators',
    description: 'Install, configure, and maintain an organization local area network, wide area network, data communications network, operating systems, and physical and virtual servers.',
    jobZone: 4,
    skills: [
      { externalId: '2.C.3.a', importance: 4.7, level: 4.6 },
      { externalId: '2.C.9.a', importance: 4.4, level: 4.3 },
      { externalId: '2.B.3.b', importance: 4.1, level: 4.0 },
      { externalId: '2.B.3.k', importance: 4.0, level: 4.0 },
      { externalId: '2.B.2.i', importance: 4.2, level: 4.2 },
    ],
  },
];
