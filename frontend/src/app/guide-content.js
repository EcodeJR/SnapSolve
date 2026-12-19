export const guideFeatures = [
  {
    id: 'today',
    name: 'Today',
    group: 'Start',
    icon: 'home',
    href: '/app',
    where: 'Main navigation',
    purpose:
      'Your starting point for a study session: recent work, due reviews, and shortcuts to your next activity.',
    steps: [
      'Set an optional learning goal.',
      'Pick a question, a review, or a new activity.',
      'Return here when you want to pick up where you left off.',
    ],
  },
  {
    id: 'capture',
    name: 'Capture',
    group: 'Start',
    icon: 'camera',
    href: '/app/capture',
    where: 'Main navigation',
    purpose:
      'Bring a question into your workspace by typing it, uploading a picture, or using your camera.',
    steps: [
      'Type a question or choose a clear photo.',
      'Crop or rotate the image if needed.',
      'Check the recognized text before asking for help.',
    ],
    note: 'Recognition can miss details. Correct the text so you solve the question you intended.',
  },
  {
    id: 'working',
    name: 'Hints & checked working',
    group: 'Start',
    icon: 'bulb',
    href: '/app/capture?sample=1',
    where: 'Inside a captured question',
    purpose:
      'Work through a question with progressive hints, explanations, and a chance to check your own steps.',
    steps: [
      'Try a hint before revealing the answer.',
      'For supported algebra, enter one full equation per line to check your working.',
      'Save a mistake for review or try a related question.',
    ],
    note: 'Automatic step checking supports linear equations in x. General explanations are AI-assisted.',
  },
  {
    id: 'tutor',
    name: 'Tutor',
    group: 'Create',
    icon: 'chat',
    href: '/app/tutor',
    where: 'New activity → Talk it through',
    purpose:
      'Ask a focused follow-up question and talk through the part you do not yet understand.',
    steps: [
      'Choose Talk it through under New activity.',
      'Describe what is confusing, or use the context from a saved problem.',
      'Ask follow-up questions in the same conversation.',
    ],
    note: 'The tutor uses recent conversation context. Check important AI-generated claims.',
  },
  {
    id: 'study',
    name: 'Study guides & quizzes',
    group: 'Create',
    icon: 'book',
    href: '/app/study',
    where: 'New activity → Build a study guide',
    purpose: 'Turn a topic into study notes and a quiz you can use to test your understanding.',
    steps: [
      'Enter a specific topic and choose the available options.',
      'Read the notes, edit them if needed, then switch to Practice.',
      'Answer the quiz and review the explanations.',
    ],
    note: 'Generated notes and quiz keys can be wrong. Verify important facts with your course material.',
  },
  {
    id: 'writing',
    name: 'Writing feedback',
    group: 'Create',
    icon: 'edit',
    href: '/app/writing',
    where: 'New activity → Improve your writing',
    purpose:
      'Review grammar, clarity, and style suggestions while keeping control of your own words.',
    steps: [
      'Paste your original writing.',
      'Read each suggestion and its reason.',
      'Apply only the changes you want; undo or restore a revision when needed.',
    ],
    note: 'Suggestions are optional. Your voice and final wording are yours to choose.',
  },
  {
    id: 'subjects',
    name: 'Subjects & study plans',
    group: 'Organize',
    icon: 'folder',
    href: '/app/subjects',
    where: 'Main navigation',
    purpose:
      'Organize saved work and source material around a subject and plan a focused study session.',
    steps: [
      'Create a subject space.',
      'Add or organize related notes and saved work.',
      'Use the subject’s study-session tools to decide what to work on next.',
    ],
    note: 'Sign in to save subject spaces to your account.',
  },
  {
    id: 'sources',
    name: 'Notes, PDFs & source questions',
    group: 'Organize',
    icon: 'file',
    href: '/app/subjects',
    where: 'Inside a subject → Sources',
    purpose:
      'Ask questions about the source text you saved and follow references back to its passages.',
    steps: [
      'Open a subject and add pasted notes or a text-based PDF.',
      'Review and confirm the extracted text.',
      'Open the source and ask a question about its contents.',
    ],
    note: 'Scanned PDFs may need transcription. Passage references identify supplied text; relevance remains AI-assessed.',
  },
  {
    id: 'library',
    name: 'Library',
    group: 'Organize',
    icon: 'folder',
    href: '/app/library',
    where: 'Main navigation',
    purpose:
      'Find your saved questions, guides, writing, notes, conversations, and downloaded copies.',
    steps: [
      'Choose the Saved, Mistakes, Conversations, or Downloads tab.',
      'Search or filter the available records.',
      'Open a record to continue working with it.',
    ],
    note: 'Cloud records belong to your signed-in account. Guest work is not automatically saved to an account.',
  },
  {
    id: 'practice',
    name: 'Practice & scheduled reviews',
    group: 'Practice',
    icon: 'layers',
    href: '/app/practice',
    where: 'Main navigation',
    purpose:
      'Try a related algebra question independently and revisit mistakes when a review is due.',
    steps: [
      'Choose a fresh question or a due review.',
      'Submit your own answer; use a hint if you need one.',
      'Record how difficult it felt and review the feedback.',
    ],
    note: 'Assisted attempts are recorded honestly. The checked practice pilot covers linear equations.',
  },
  {
    id: 'mistakes',
    name: 'Mistake notebook',
    group: 'Practice',
    icon: 'edit',
    href: '/app/library',
    where: 'Library → Mistakes',
    purpose: 'Keep the mistakes worth learning from instead of losing them after an explanation.',
    steps: [
      'Save a mistake after checking your working or practice answer.',
      'Open the Mistakes tab in Library to review or edit its diagnosis.',
      'Find scheduled, supported reviews in Practice.',
    ],
    note: 'Saving a non-math mistake does not create an unrelated algebra review.',
  },
  {
    id: 'progress',
    name: 'Progress',
    group: 'Practice',
    icon: 'chart',
    href: '/app/progress',
    where: 'Main navigation',
    purpose:
      'See evidence from your recorded attempts and reviews so you can choose your next study step.',
    steps: [
      'Practise and review while signed in.',
      'Open Progress to see the available activity and review information.',
      'Use the results to decide what needs another attempt.',
    ],
    note: 'Activity is not a certified grade or mastery score. A new account may have no history yet.',
  },
  {
    id: 'concept',
    name: 'Concept Lab',
    group: 'Practice',
    icon: 'bulb',
    href: '/app/practice',
    where: 'Practice → Concept Lab',
    purpose: 'Explore how a line changes when you move its coefficient and constant.',
    steps: [
      'Find Concept Lab on the Practice page.',
      'Move the controls and observe the graph and table.',
      'Predict a value before checking it.',
    ],
    note: 'This lab demonstrates linear functions with checked arithmetic; it is not a general simulation engine.',
  },
  {
    id: 'downloads',
    name: 'Downloads & offline practice',
    group: 'Organize',
    icon: 'download',
    href: '/app/library',
    where: 'Library → Downloads; Practice',
    purpose:
      'Keep selected text copies and practice questions on this device for use without a connection.',
    steps: [
      'Download a supported saved record or practice set while online.',
      'Open Downloads in Library or the downloaded set in Practice.',
      'Reconnect to sync supported pending attempts.',
    ],
    note: 'Images and AI generation need a connection. Downloads stay in this browser and can be cleared in Settings.',
  },
  {
    id: 'sharing',
    name: 'Sharing & exports',
    group: 'Organize',
    icon: 'share',
    href: '/app/library',
    where: 'Inside a saved record; Settings → Export',
    purpose: 'Share a chosen result or download a copy of your own account data.',
    steps: [
      'Open a saved record to create an expiring read-only share link.',
      'Revoke the link when you no longer want it shared.',
      'Use Settings to export your account data.',
    ],
    note: 'Anyone with a share link can view its snapshot until it expires or is revoked. Original uploads are excluded from shared snapshots.',
  },
  {
    id: 'classes',
    name: 'Classroom pilot',
    group: 'Account',
    icon: 'people',
    href: '/app/classes',
    where: 'Sidebar or mobile navigation menu',
    purpose:
      'Join an invited classroom or manage a small pilot group with checked algebra assignments.',
    steps: [
      'Sign in and open Classroom pilot.',
      'Join with an invite code, or create a class if you are teaching.',
      'Work with the assignments and feedback available to your role.',
    ],
    note: 'The pilot supports checked linear-equation assignments. It is not a full school management system.',
  },
  {
    id: 'settings',
    name: 'Settings & your account',
    group: 'Account',
    icon: 'settings',
    href: '/app/settings',
    where: 'Sidebar or your account avatar',
    purpose:
      'Choose a theme, update your profile and learning goal, and manage your account and saved data.',
    steps: [
      'Choose light, dark, or your device theme.',
      'Update your preferences or check your usage.',
      'Export data, sign out of devices, or delete your account when needed.',
    ],
    note: 'Account deletion permanently removes your stored study data. Export anything you want to keep first.',
  },
  {
    id: 'help',
    name: 'Help & feedback',
    group: 'Account',
    icon: 'help',
    href: '/help',
    where: 'Sidebar or the public Help page',
    purpose:
      'Get help with a confusing feature and tell us what worked, what broke, or what you would like next.',
    steps: [
      'Open Help & feedback.',
      'Read the available help or send a message.',
      'Include enough context to explain the issue, without passwords or sensitive documents.',
    ],
  },
];
export const tourSteps = [
  {
    title: 'One question is a great place to start.',
    intro:
      'Welcome to your study space. Start small, ask for a hint, and build from the part you already understand.',
    features: ['today', 'capture', 'working'],
  },
  {
    title: 'Choose the kind of help you need.',
    intro:
      'The New activity button opens three more ways to study. You can also find these tools from Today.',
    features: ['tutor', 'study', 'writing'],
  },
  {
    title: 'Give your learning a place to live.',
    intro:
      'Keep related work together and return to the things that helped. Sign in to save your work to your account.',
    features: ['subjects', 'sources', 'library'],
  },
  {
    title: 'Try it, revisit it, make it stick.',
    intro:
      'An explanation is a starting point. Use your own attempts and saved mistakes to choose what to practise next.',
    features: ['practice', 'mistakes', 'progress', 'concept'],
  },
  {
    title: 'Make this workspace work for you.',
    intro:
      'There is no need to learn everything at once. The full Study guide stays available whenever you need it.',
    features: ['downloads', 'sharing', 'classes', 'settings', 'help'],
  },
];
export function featureForPath(pathname) {
  if (pathname.startsWith('/app/problems/'))
    return guideFeatures.find((item) => item.id === 'working');
  if (pathname.startsWith('/app/sources/'))
    return guideFeatures.find((item) => item.id === 'sources');
  return (
    guideFeatures.find(
      (item) => item.href.split('?')[0] !== '/app' && pathname.startsWith(item.href.split('?')[0]),
    ) || guideFeatures[0]
  );
}
