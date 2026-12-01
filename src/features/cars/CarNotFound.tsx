import { ArrowLeft, Wrench } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { paths } from "@/app/router";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";

/** What any tab of a car shows when the car isn't there (deleted, or a link that was never right). */
export function CarNotFound() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-2xl px-4 pt-[calc(env(safe-area-inset-top)+1rem)]">
      <Empty
        icon={<Wrench className="h-6 w-6" />}
        title={t("car.notFoundTitle")}
        description={t("car.notFoundDescription")}
        className="mt-6"
      >
        <Button variant="outline" asChild>
          <a href={paths.garage}>
            <ArrowLeft className="h-4 w-4" /> {t("car.backToGarage")}
          </a>
        </Button>
      </Empty>
    </main>
  );
}
