import { FloatingGlass } from '../glass/FloatingGlass';
import { Scramble } from './Scramble';

export function Toast({ message }: { message: { id: number; text: string } | null }) {
  return (
    <div className="toast-area" role="status" aria-live="polite">
      {message && (
        <FloatingGlass key={message.id} cut={[0, 12, 0, 0]} bevel={6} thickness={14} className="toast">
          <i className="sig-block" aria-hidden="true" /><Scramble text={message.text} on="view" seconds={0.4} />
        </FloatingGlass>
      )}
    </div>
  );
}
