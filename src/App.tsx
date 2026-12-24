import { WorkbenchDialogs } from "@/components/workbench/WorkbenchDialogs";
import { WorkbenchFooter } from "@/components/workbench/WorkbenchFooter";
import { WorkbenchHeader } from "@/components/workbench/WorkbenchHeader";
import { WorkbenchMain } from "@/components/workbench/WorkbenchMain";
import { WorkbenchShell } from "@/components/workbench/WorkbenchShell";
import { PipelineProvider } from "@/context/PipelineContext";

export function App() {
  return (
    <PipelineProvider>
      <WorkbenchShell>
        <WorkbenchHeader />
        <WorkbenchMain />
        <WorkbenchFooter />
        <WorkbenchDialogs />
      </WorkbenchShell>
    </PipelineProvider>
  );
}

export default App;
