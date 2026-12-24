import type { ReactNode, SVGProps } from 'react';

const make = (paths: ReactNode) =>
  function Icon(props: SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5"
        strokeLinecap="butt" strokeLinejoin="miter" aria-hidden="true" {...props}>
        {paths}
      </svg>
    );
  };

export const IconClose = make(<path d="m5 5 14 14M19 5 5 19" />);
export const IconOut = make(<path d="M7 17 18 6M9 6h9v9" />);
