import { useEffect } from "react";
import ImportWizard from "../features/import/views/ImportWizard";
import useAppStore from "../store/useAppStore";
import { useImportStore } from "../features/import/hooks/useImportStore";

export default function ImportClients({ setActivePage }) {
  const setGlobalActivePage = useAppStore((s) => s.setActivePage);
  const resetWizardState = useImportStore((s) => s.resetWizardState);
  const setActiveSession = useImportStore((s) => s.setActiveSession);

  useEffect(() => {
    resetWizardState();
    setActiveSession(null);
  }, []);

  const handleClose = () => {
    resetWizardState();
    if (setActivePage) {
      setActivePage("Clients");
    } else {
      setGlobalActivePage("Clients");
    }
  };

  return (
    <div className="h-full w-full bg-background relative">
      <ImportWizard onClose={handleClose} entityType="Client" />
    </div>
  );
}