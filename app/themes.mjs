const brutalist = {
  '--cal-font-display': "'Archivo Black', sans-serif",
  '--cal-font-body': "'Work Sans', sans-serif",
  '--cal-font-mono': "'Space Mono', monospace",
  '--cal-radius': '0',
  '--cal-radius-pill': '0',
  '--cal-border-1': '1px',
  '--cal-border-2': '2px',
  '--cal-border-3': '3px',
  '--cal-border-4': '4px',
  '--cal-stripe': '4px',
  '--cal-case': 'uppercase',
  '--cal-tracking': '1px',
  '--cal-shadow-dialog': 'none',
  '--cal-glow-live': 'none',
  '--cal-glow-focus': 'none',
};

function borders(width) {
  return {
    '--cal-border-1': width, '--cal-border-2': width,
    '--cal-border-3': width, '--cal-border-4': width,
  };
}

const minimal = {
  ...brutalist,
  ...borders('1px'),
  '--cal-stripe': '3px',
  '--cal-font-display': "'IBM Plex Sans', sans-serif",
  '--cal-font-body': "'IBM Plex Sans', sans-serif",
  '--cal-font-mono': "'IBM Plex Mono', monospace",
  '--cal-radius': '6px',
  '--cal-radius-pill': '6px',
  '--cal-case': 'none',
  '--cal-tracking': '0px',
  '--cal-shadow-dialog': '0 6px 24px rgba(0, 0, 0, 0.18)',
};

export const THEMES = [
  {
    id: 'default', label: 'Default', colorScheme: 'light',
    tokens: brutalist,
    palette: ['#315dc6', '#087761', '#8d287d', '#936115', '#4d5694', '#396c28', '#ac442b', '#46515c'],
    vars: {
      '--black': '#181818', '--white': '#ffffff', '--grey-sunken': '#f4f4f4',
      '--grey-border': '#dadada', '--content-secondary': '#444444', '--content-tertiary': '#666666',
      '--danger': '#a21414', '--focus': '#315dc6',
    },
  },
  {
    id: 'dark', label: 'Dark', colorScheme: 'dark',
    tokens: brutalist,
    palette: ['#8ab4ff', '#5cc9ab', '#df8ad7', '#dec16a', '#aba9fa', '#a2ce76', '#ffac82', '#9cb2c9'],
    vars: {
      '--black': '#f4f4f4', '--white': '#181818', '--grey-sunken': '#232323',
      '--grey-border': '#515151', '--content-secondary': '#cccccc', '--content-tertiary': '#aaaaaa',
      '--danger': '#ff8080', '--focus': '#8ab4ff',
    },
  },
  {
    id: 'vaporwave', label: 'Vaporwave', colorScheme: 'dark',
    tokens: {
      ...brutalist,
      ...borders('2px'),
      '--cal-stripe': '3px',
      '--cal-font-display': "'Lobster Two', serif",
      '--cal-font-body': "'Quicksand', sans-serif",
      '--cal-radius': '14px',
      '--cal-radius-pill': '999px',
      '--cal-glow-live': 'inset 0 0 12px #ff79c65c',
      '--cal-glow-focus': '0 0 12px #73f5eea6',
    },
    palette: ['#ff9bea', '#73f5ee', '#c0a2ff', '#f877b6', '#79b8ff', '#e3c0ff', '#55d3ca', '#b887e8'],
    vars: {
      '--black': '#ffe6ff', '--white': '#250b36', '--grey-sunken': '#331344',
      '--grey-border': '#8a4caa', '--content-secondary': '#ff9bea', '--content-tertiary': '#b39ab5',
      '--danger': '#ff85a9', '--focus': '#73f5ee',
    },
  },
  {
    id: 'retro', label: 'Retro', colorScheme: 'light',
    tokens: {
      ...brutalist,
      ...borders('3px'),
      '--cal-font-display': "'Fraunces', serif",
      '--cal-radius': '10px',
      '--cal-radius-pill': '999px',
      '--cal-case': 'none',
    },
    palette: ['#a44417', '#896409', '#664126', '#926c3b', '#b75225', '#68501b', '#75482b', '#9d6036'],
    vars: {
      '--black': '#38230e', '--white': '#fff5da', '--grey-sunken': '#f7e4b3',
      '--grey-border': '#bf8941', '--content-secondary': '#604021', '--content-tertiary': '#775323',
      '--danger': '#a21414', '--focus': '#805013',
    },
  },
  {
    id: 'terminal', label: 'Terminal', colorScheme: 'dark', font: 'var(--cal-font-body, monospace)',
    tokens: {
      ...brutalist,
      ...borders('1px'),
      '--cal-stripe': '3px',
      '--cal-font-display': "'VT323', monospace",
      '--cal-font-body': "'Space Mono', monospace",
      '--cal-glow-live': 'inset 0 0 12px #33ff664d',
      '--cal-glow-focus': '0 0 12px #33ff6699',
    },
    palette: ['#33ff66', '#ffd84d', '#69e88a', '#ed9d32', '#b0f445', '#39be89', '#e9ef8e', '#6bb637'],
    vars: {
      '--black': '#33ff66', '--white': '#000000', '--grey-sunken': '#101b13',
      '--grey-border': '#286b3a', '--content-secondary': '#69e88a', '--content-tertiary': '#6abd80',
      '--danger': '#ff8080', '--focus': '#33ff66',
    },
  },
  {
    id: 'solarized-light', label: 'Solarized Light', colorScheme: 'light',
    tokens: minimal,
    palette: ['#1c6da4', '#177c76', '#866100', '#7562a8', '#52712a', '#a24223', '#4d6570', '#923f6e'],
    vars: {
      '--black': '#073642', '--white': '#fdf6e3', '--grey-sunken': '#eee8d5',
      '--grey-border': '#93a1a1', '--content-secondary': '#42585f', '--content-tertiary': '#546970',
      '--danger': '#b82421', '--focus': '#268bd2',
    },
  },
  {
    id: 'nord', label: 'Nord', colorScheme: 'dark',
    tokens: minimal,
    palette: ['#88c0d0', '#a3be8c', '#ebcb8b', '#b48ead', '#81a1c1', '#d08770', '#d8dee9', '#8fbcbb'],
    vars: {
      '--black': '#eceff4', '--white': '#2e3440', '--grey-sunken': '#272c36',
      '--grey-border': '#4c566a', '--content-secondary': '#d8dee9', '--content-tertiary': '#9ca9be',
      '--danger': '#ff929b', '--focus': '#88c0d0',
    },
  },
  {
    id: 'dracula', label: 'Dracula', colorScheme: 'dark',
    tokens: {
      ...brutalist,
      ...borders('1px'),
      '--cal-stripe': '3px',
      '--cal-font-display': "'Pirata One', serif",
      '--cal-font-body': 'Inter, sans-serif',
      '--cal-font-mono': "'Fira Code', monospace",
      '--cal-radius': '8px',
      '--cal-radius-pill': '8px',
      '--cal-glow-live': 'inset 0 0 12px #bd93f966',
      '--cal-glow-focus': '0 0 12px #bd93f999',
    },
    palette: ['#bd93f9', '#ff79c6', '#8be9fd', '#50fa7b', '#f1fa8c', '#ffb86c', '#a7a9ff', '#ef9fff'],
    vars: {
      '--black': '#f8f8f2', '--white': '#282a36', '--grey-sunken': '#21222c',
      '--grey-border': '#6272a4', '--content-secondary': '#bd93f9', '--content-tertiary': '#a69ab5',
      '--danger': '#ff5555', '--focus': '#bd93f9',
    },
  },
];

export function themeById(id) {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}

export function applyTheme(id, root = document.documentElement) {
  const theme = themeById(id);
  for (const [name, value] of Object.entries({ ...theme.vars, ...theme.tokens })) root.style.setProperty(name, value);
  root.style.colorScheme = theme.colorScheme;
  root.dataset.theme = theme.id;
  root.style.fontFamily = theme.font ?? '';
}
