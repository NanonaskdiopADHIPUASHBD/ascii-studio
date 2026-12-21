import 'react';

declare module 'react' {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'claude-people': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement>;
      'claude-comment': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement>;
      'claude-share': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement>;
    }
  }
}

declare global {
  interface Window {
    claude?: {
      use?: (name: string) => Promise<unknown>;
      hot?: { snapshot: (fn: () => unknown) => void; ready?: (fn: (data: unknown) => void) => void; data?: unknown };
    };
  }
}
