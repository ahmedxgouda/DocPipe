import { WorkbenchCanvas } from "@/components/workbench/WorkbenchCanvas";
import { WorkbenchCardQueue } from "@/components/workbench/WorkbenchCardQueue";
import { WorkbenchDialogs } from "@/components/workbench/WorkbenchDialogs";
import { WorkbenchFooter } from "@/components/workbench/WorkbenchFooter";
import { WorkbenchHeader } from "@/components/workbench/WorkbenchHeader";
import { WorkbenchShell } from "@/components/workbench/WorkbenchShell";
import { WorkbenchSidebar } from "@/components/workbench/WorkbenchSidebar";
import { PipelineProvider } from "@/context/PipelineContext";

export function App() {
  return (
    <PipelineProvider>
      <WorkbenchShell>
        <WorkbenchHeader />
        <div className="flex flex-1 overflow-hidden">
          <WorkbenchSidebar />
          <WorkbenchCanvas />
          <WorkbenchCardQueue />
        </div>
        <WorkbenchFooter />
        <WorkbenchDialogs />
      </WorkbenchShell>
    </PipelineProvider>
  );
}

export default App;
