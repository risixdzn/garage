import i18n from "i18next";
import { describe, expect, it } from "vitest";
import { enUS } from "./locales/en-US";
import { ptBR } from "./locales/pt-BR";
import { languageForLocale, resolveLanguage } from "./languages";
import { resources } from "./index";

/** Every key path in a nested messages object, e.g. "garage.title". */
function keys(messages: object, prefix = ""): string[] {
  return Object.entries(messages).flatMap(([key, value]) =>
    value && typeof value === "object" && !Array.isArray(value) ? keys(value, prefix + key + ".") : [prefix + key],
  );
}

describe("languages", () => {
  it("picks Brazilian Portuguese for any Portuguese, American English otherwise", () => {
    expect(languageForLocale("pt-BR")).toBe("pt-BR");
    expect(languageForLocale("pt-PT")).toBe("pt-BR");
    expect(languageForLocale("pt")).toBe("pt-BR");
    expect(languageForLocale("en-GB")).toBe("en-US");
    expect(languageForLocale("es-AR")).toBe("en-US");
  });
  it("a chosen language wins over the phone's", () => {
    expect(resolveLanguage("automatic", "pt-BR")).toBe("pt-BR");
    expect(resolveLanguage("en-US", "pt-BR")).toBe("en-US");
    expect(resolveLanguage("pt-BR", "en-US")).toBe("pt-BR");
  });
});

describe("translations", () => {
  it("Portuguese has exactly the English keys, and no empty texts", () => {
    expect(keys(ptBR)).toEqual(keys(enUS));
    const empty = keys(ptBR).filter(
      (key) => key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], ptBR) === "",
    );
    expect(empty).toEqual([]);
  });

  it("fills in counts and values in both languages", async () => {
    const t = i18n.createInstance();
    await t.init({ resources, lng: "pt-BR", fallbackLng: "en-US", interpolation: { escapeValue: false } });
    expect(t.t("garage.installedCount", { count: 0 })).toBe("0 instaladas");
    expect(t.t("garage.installedCount", { count: 1 })).toBe("1 instalada");
    expect(t.t("garage.installedCount", { count: 3 })).toBe("3 instaladas");
    expect(t.t("modCard.markAs.bought")).toBe("Marcar como comprado hoje");
    expect(t.t("modForm.errors.badDate.installed")).toBe("A data da instalação parece errada. Escolha de novo ou deixe em branco.");
    expect(t.t("modForm.stepDate.planned")).toBe("Data do planejamento");
    await t.changeLanguage("en-US");
    expect(t.t("garage.installedCount", { count: 0 })).toBe("0 installed");
    expect(t.t("modCard.markAs.bought")).toBe("Mark as bought today");
    expect(t.t("modForm.errors.badDate.installed")).toBe("The install date doesn't look right. Pick it again or clear it.");
    expect(t.t("modForm.stepDate.planned")).toBe("Planned date");
    expect(
      t.t("settings.data.stored", { cars: t.t("settings.data.cars", { count: 1 }), mods: t.t("settings.data.mods", { count: 3 }) }),
    ).toBe("1 car · 3 modifications stored");
  });
});
