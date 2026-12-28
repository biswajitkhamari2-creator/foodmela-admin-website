import { CURRENT_PANEL } from '../api';

export default function ComingSoon() {
  return (
    <div className="pm-empty">
      <h3>This page is not connected here yet</h3>
      <p>Do this job in the current admin panel. It is already linked to the app.</p>
      <a className="pm-btn pm-btn--go" href={CURRENT_PANEL} target="_blank" rel="noreferrer">Open current panel</a>
    </div>
  );
}
