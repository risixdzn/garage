"""Finds the localizable strings in the app's Swift sources, as String Catalog keys.

  python3 tools/strings.py keys        # every key found
  python3 tools/strings.py build       # writes Localizable.xcstrings from tools/pt_BR.py, failing on missing keys
"""
import json, re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "Garage"

CONTEXTS = [
    r'Text\(', r'Label\(', r'Button\(', r'Section\(', r'navigationTitle\(', r'Toggle\(', r'Picker\(', r'LabeledContent\(',
    r'TextField\(', r'ContentUnavailableView\(', r'String\(localized:\s*', r'Menu\(', r'Tab\(', r'confirmationDialog\(',
    r'alert\(', r'text:\s*', r'title:\s*', r'confirm:\s*', r'NavigationLink\(', r'Gauge\(', r'case \.[a-zA-Z]+:\s*',
    r'Figure\(title:\s*', r'\?\s*', r':\s*(?=")', r'LocalizationValue\(',
]
INT_EXPR = re.compile(r'(\.count$|^days$|^months$|^count$|^day$|^minHistory$|^i \+ 1$|counts\.|missingPhotos|^\$0\.months$|\.settings \+)')

def literals(text):
    """Swift string literals with their start offsets; interpolations kept as written."""
    i, n = 0, len(text)
    while i < n:
        if text.startswith('//', i):
            i = text.find('\n', i)
            if i < 0: return
            continue
        if text[i] == '"' and not text.startswith('"""', i):
            start = i
            i += 1
            buf, depth = '', 0
            while i < n:
                c = text[i]
                if c == '\\' and text[i + 1] == '(' and depth == 0:
                    j, d = i + 2, 1
                    while d:
                        if text[j] == '(': d += 1
                        elif text[j] == ')': d -= 1
                        j += 1
                    buf += '\x00' + text[i + 2:j - 1] + '\x01'
                    i = j
                    continue
                if c == '\\':
                    buf += text[i:i + 2]; i += 2; continue
                if c == '"': break
                buf += c; i += 1
            yield start, buf
        i += 1

def to_key(lit):
    def spec(m):
        return '%lld' if INT_EXPR.search(m.group(1).strip()) else '%@'
    key = re.sub('\x00(.*?)\x01', spec, lit, flags=re.S)
    return key.replace('\\n', '\n').replace('\\"', '"')

def keys():
    found = {}
    ctx = re.compile('(' + '|'.join(CONTEXTS) + r')$')
    for path in sorted(SRC.rglob('*.swift')):
        text = path.read_text()
        for start, lit in literals(text):
            before = text[max(0, start - 40):start]
            if not ctx.search(before): continue
            if not re.search(r'[A-Za-z]{2}', re.sub('\x00.*?\x01', '', lit, flags=re.S)): continue
            if re.fullmatch(r'[a-z0-9.\-]+(\.[a-z0-9.\-]+)+', lit) and ' ' not in lit and lit != 'readme.text': continue  # symbols
            found.setdefault(to_key(lit), f'{path.name}')
    return found

SYMBOLS = re.compile(r'^[a-z0-9]+(\.[a-z0-9]+)+$')

if __name__ == '__main__':
    found = {k: v for k, v in keys().items() if not SYMBOLS.match(k)}
    if sys.argv[1] == 'keys':
        for k, v in sorted(found.items()): print(f'{v}\t{k!r}')
    elif sys.argv[1] == 'build':
        sys.path.insert(0, str(ROOT / 'tools'))
        from pt_BR import PT, EN_OVERRIDES, EXTRA, SKIP
        wanted = (set(found) | set(EXTRA)) - SKIP
        missing = sorted(k for k in wanted if k not in PT)
        if missing:
            print('MISSING pt-BR for:'); [print('  ', repr(k)) for k in missing]; sys.exit(1)
        catalog = {"sourceLanguage": "en", "version": "1.0", "strings": {}}
        for key in sorted(PT):
            value = PT[key]
            entry = {"extractionState": "manual", "localizations": {}}
            def unit(v):
                if isinstance(v, tuple):
                    one, other = v
                    return {"variations": {"plural": {"one": {"stringUnit": {"state": "translated", "value": one}},
                                                       "other": {"stringUnit": {"state": "translated", "value": other}}}}}
                return {"stringUnit": {"state": "translated", "value": v}}
            entry["localizations"]["pt-BR"] = unit(value)
            if key in EN_OVERRIDES: entry["localizations"]["en"] = unit(EN_OVERRIDES[key])
            catalog["strings"][key] = entry
        (SRC / 'Localizable.xcstrings').write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')
        unused = sorted(set(PT) - wanted)
        print(f'{len(PT)} keys written; {len(unused)} not found in code' + (': ' + ', '.join(map(repr, unused[:20])) if unused else ''))
