import { useEffect, useRef } from 'react';
import { PROFILE_DATA } from '../profile';

const format = new Intl.DateTimeFormat('en-GB', {
  timeZone: PROFILE_DATA.timezone, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
});

/** Local time where I am. Writes to the DOM directly once a second. */
export function Clock() {
  const ref = useRef<HTMLTimeElement>(null);
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      if (ref.current) ref.current.textContent = format.format(new Date());
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    tick();
    return () => clearTimeout(timer);
  }, []);
  return <><time ref={ref} className="num" /> {PROFILE_DATA.timezoneLabel}</>;
}
