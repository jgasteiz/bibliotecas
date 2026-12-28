import { setBeta } from "../lib/beta-action.js";

export function BetaToggle({ enabled, labeled = false }) {
  return (
    <form action={setBeta} className="beta-form">
      <input type="hidden" name="enabled" value={enabled ? "1" : "0"} />
      <button
        type="submit"
        className={enabled ? "beta on" : "beta"}
        role="switch"
        aria-checked={enabled}
        aria-label={enabled ? "Desactivar beta" : "Activar beta"}
      >
        {labeled ? (
          <span className="beta-copy">
            <strong>Beta</strong>
            <span>{enabled ? "Catálogo local" : "Catálogo en línea"}</span>
          </span>
        ) : <span>Beta</span>}
        <span className="beta-track" aria-hidden="true"><span className="beta-knob" /></span>
      </button>
    </form>
  );
}
