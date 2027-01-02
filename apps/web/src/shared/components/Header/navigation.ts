import { BookOpen, BrainCircuit, Lightbulb, Network } from 'lucide-react';

import type { NavigationCategory } from './navigation.types';

export const GITHUB_URL = 'https://github.com/LIVARA-Group/slic';

export const navigation: NavigationCategory[] = [
  {
    label: 'Product',
    icon: BrainCircuit,
    groups: [
      {
        label: 'SLIC',
        items: [
          {
            label: 'SLIC Personal',
            description: 'Your personal intelligence system and second brain.',
            to: '/',
          },
          {
            label: 'SLIC Research',
            description: 'A separate environment for research and investigation.',
          },
        ],
      },
      {
        label: 'Explore',
        items: [
          {
            label: 'Core capabilities',
            description: 'Discover what makes up the SLIC experience.',
          },
          {
            label: 'Product philosophy',
            description: 'A system built around your own thinking.',
          },
        ],
      },
    ],
  },
  {
    label: 'Concepts',
    icon: Lightbulb,
    groups: [
      {
        label: 'Memory',
        items: [
          {
            label: 'Short-term memory',
            description: 'STM: incoming ideas, impulses and information.',
          },
          {
            label: 'Long-term memory',
            description: 'LTM: your structured knowledge and understanding.',
          },
        ],
      },
      {
        label: 'Structure',
        items: [
          { label: 'Layers', description: 'Hierarchical depth and contextual exploration.' },
          { label: 'Relations', description: 'Bidirectional connections between entities.' },
        ],
      },
      {
        label: 'Context',
        items: [
          {
            label: 'Provenance',
            description: 'Where information comes from and how it evolves.',
          },
          {
            label: 'Complexity',
            description: 'Understanding relationships within complex systems.',
          },
        ],
      },
    ],
  },
  {
    label: 'Architecture',
    icon: Network,
    groups: [
      {
        label: 'Foundations',
        items: [
          {
            label: 'System architecture',
            description: 'The foundations and structure of SLIC.',
          },
          {
            label: 'Privacy & security',
            description: 'Data ownership, authentication and protection.',
          },
        ],
      },
      {
        label: 'Contours',
        items: [
          {
            label: 'Personal contour',
            description: 'Identity, storage and boundaries of SLIC Personal.',
          },
          {
            label: 'Research contour',
            description: 'A separate research environment and its boundaries.',
          },
        ],
      },
    ],
  },
  {
    label: 'Resources',
    icon: BookOpen,
    groups: [
      {
        label: 'Learn',
        items: [
          {
            label: 'Documentation',
            description: 'Guides, concepts and technical documentation.',
          },
        ],
      },
      {
        label: 'Project',
        items: [
          {
            label: 'GitHub',
            description: 'Source code and project development.',
            href: GITHUB_URL,
          },
          {
            label: 'Changelog',
            description: 'Follow product updates and improvements.',
          },
        ],
      },
    ],
  },
];
