import { setApiMode } from "../lib/api-mode-action.js";

export function ApiModeCheckbox({ enabled, labeled = false }) {
  return (
    <form action={setApiMode} className="api-form">
      <label className="api-mode">
        <input type="checkbox" name="api" value="1" defaultChecked={enabled} />
        {labeled ? (
          <span className="api-copy">
            <strong>Modo API</strong>
            <span>Más lento, pero más preciso y fiable.</span>
          </span>
        ) : <span>Modo API</span>}
      </label>
    </form>
  );
}
