import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Suggestions } from "@/components/ui/suggestions";
import { knownName, suggest, togglePick } from "@/domain/terms";

/**
 * A text field with names to tap under it: those of `names` that match what is
 * typed so far. A tap fills one in, a second tap on it clears the field, and
 * typing something new is always possible. A name typed with other capitals or
 * accents than the list has turns into the list's spelling on leaving the
 * field, which is how it will be saved.
 */
export function NameField(props: {
  id: string;
  label: string;
  description: string;
  placeholder: string;
  value: string;
  names: readonly string[];
  onChange: (value: string) => void;
}) {
  const options = suggest(props.names, props.value);
  const known = knownName(props.names, props.value);
  return (
    <Field id={props.id} label={props.label} description={props.description}>
      <Input
        id={props.id}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        onBlur={() => {
          if (known && known !== props.value) props.onChange(known);
        }}
        placeholder={props.placeholder}
        autoComplete="off"
      />
      {options.length > 0 && (
        <Suggestions options={options} selected={known} onPick={(name) => props.onChange(togglePick(props.value, name))} />
      )}
    </Field>
  );
}
