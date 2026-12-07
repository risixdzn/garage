"""Lists the strings Xcode extracted from the code that have no pt-BR translation."""
import sys, xml.etree.ElementTree as ET
ns = {"x": "urn:oasis:names:tc:xliff:document:1.2"}
root = ET.parse(sys.argv[1]).getroot()
missing = []
for f in root.findall("x:file", ns):
    if not f.get("original", "").endswith(".xcstrings"): continue
    for u in f.iter("{urn:oasis:names:tc:xliff:document:1.2}trans-unit"):
        t = u.find("x:target", ns)
        if t is None or not (t.text or "").strip() or t.get("state") == "new":
            missing.append(u.find("x:source", ns).text)
print(f"{len(missing)} untranslated")
for m in sorted(set(missing)): print("MISSING:", repr(m))
