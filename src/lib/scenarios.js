/**
 * One-click judge scenarios.
 * Every scenario executes the real natural-language parser and deterministic scheduling engine.
 * Nothing is hardcoded or faked.
 */

export const JUDGE_SCENARIOS = [
  {
    id: 'teacher_leave',
    label: 'Teacher on leave',
    subtitle: 'Patil unavailable after 11',
    icon: 'user-x',
    mode: 'direct',
    prompt: 'Patil sir is on leave after 11',
  },
  {
    id: 'lab_breakdown',
    label: 'Lab breakdown',
    subtitle: 'Lab 2 PCs down today',
    icon: 'flask',
    mode: 'direct',
    prompt: 'Lab 2 PCs are down today',
  },
  {
    id: 'consecutive_disruption',
    label: 'Consecutive disruption',
    subtitle: 'Invalidate an approved fix',
    icon: 'layers',
    mode: 'simulation_sequence',
    steps: [
      'Patil sir is on leave after 11',
      'Joshi is unavailable between 11 and 12',
    ],
  },
  {
    id: 'stress_test_demo',
    label: 'Stress-test a backup',
    subtitle: 'Test resilience of Joshi',
    icon: 'shield-alert',
    mode: 'stress_test',
    prompt: 'Patil sir is on leave after 11',
  },
  {
    id: 'no_resource',
    label: 'No available resource',
    subtitle: 'All substitutes unavailable',
    icon: 'alert-circle',
    mode: 'direct',
    prompt: 'Patil and Joshi and Deshmukh are unavailable from 11 to 12',
  },
  {
    id: 'ambiguous_input',
    label: 'Ambiguous input',
    subtitle: 'Asks for clarification',
    icon: 'help-circle',
    mode: 'direct',
    prompt: 'Sir is absent',
  },
];
