import { MAPS, decodeField } from "../../game";
import { FieldThumb } from "../FieldThumb";
import { MapThumb } from "../MapThumb";
import type { Records } from "../records";
import type { Prefs } from "../settings";

/** The fields to pick from: the eight, "surprise me", the player's own, and a box for a field code. */
export function FieldPicker({ prefs, onPrefs, records, code, setCode, field, custom }: {
  prefs: Prefs;
  onPrefs(p: Prefs): void;
  records: Records;
  /** What is typed in the field-code box. */
  code: string;
  setCode(code: string): void;
  /** The field that code names, if it is a code for one of the eight. */
  field: { mapId: string; seed: number } | null;
  /** The code itself, if it is a hand-drawn field. */
  custom: string | null;
}) {
  return (
    <>

      <div className="maps">
        <button className={`map ${prefs.mapId === "random" && !field && !custom ? "on" : ""}`} aria-pressed={prefs.mapId === "random"} onClick={() => { setCode(""); onPrefs({ ...prefs, mapId: "random" }); }}>
          <span className="lucky" aria-hidden="true">?</span>
          <strong>Surprise me</strong>
          <small>Any of the eight, picked when the battle starts.</small>
        </button>
        {MAPS.map((m) => (
          <button key={m.id} className={`map ${prefs.mapId === m.id && !field && !custom ? "on" : ""}`} aria-pressed={prefs.mapId === m.id && !field && !custom} onClick={() => { setCode(""); onPrefs({ ...prefs, mapId: m.id }); }}>
            <MapThumb mapId={m.id} />
            <strong>{m.name}</strong>
            <small>{m.blurb}</small>
            {m.twist && <small className="twist">{m.twist}</small>}
          </button>
        ))}
        {records.fields.map((f) => (
          <button key={f.code} className={`map ${custom === f.code ? "on" : ""}`} aria-pressed={custom === f.code} onClick={() => setCode(f.code)}>
            <FieldThumb code={f.code} />
            <strong>{f.name}</strong>
            <small>Your own field, drawn in the editor.</small>
          </button>
        ))}
      </div>
      <label className="code-entry">
        <span>Have a field code?</span>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="e.g. SNOW-4K2QZ"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={code.trim() !== "" && !field && !custom}
        />
        <small>
          {code.trim() === "" ? "Play exactly the field someone else played, or paste a field drawn in the editor."
            : field ? `${MAPS.find((m) => m.id === field.mapId)?.name}, that very one.`
            : custom ? `A hand-drawn field, with the ${MAPS.find((m) => m.id === decodeField(custom).look)?.name.toLowerCase() ?? "barnyard"}’s look.`
            : "That doesn’t look like a field code."}
        </small>
      </label>
    </>
  );
}
