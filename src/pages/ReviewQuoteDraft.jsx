import React, { useMemo } from 'react';
import useAppStore from '../store/useAppStore';
import { evaluateQuoteDraftViaPlugin as evaluateQuoteDraft } from '../plugins/aiPluginBridge';
import { ArrowLeft, Sparkle, WarningCircle, CheckCircle, FloppyDisk } from '@phosphor-icons/react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import DateField from '../components/ui/DateField';

export default function ReviewQuoteDraft({ setActivePage }) {
  const activeDraftId = useAppStore(s => s.activeQuoteDraftId);
  const quoteDrafts = useAppStore(s => s.quoteDrafts);
  const updateQuoteDraft = useAppStore(s => s.updateQuoteDraft);
  const finalizeQuoteDraft = useAppStore(s => s.finalizeQuoteDraft);

  const draft = useMemo(() => quoteDrafts.find(d => String(d.id) === String(activeDraftId)), [quoteDrafts, activeDraftId]);

  if (!draft) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center h-full">
        <WarningCircle size={48} className="text-muted-foreground mb-4" />
        <h2 className="text-lg font-semibold">Quote Draft Not Found</h2>
        <p className="text-muted-foreground mb-6">The quote draft you are looking for does not exist or has been deleted.</p>
        <Button onClick={() => setActivePage("Dashboard")}>Return to Dashboard</Button>
      </div>
    );
  }

  const { missingFields, completionScore } = evaluateQuoteDraft(draft);

  const handleUpdateBaseRisk = (field, value) => {
    updateQuoteDraft(draft.id, { baseRisk: { ...draft.baseRisk, [field]: value } });
  };
  const handleUpdateCover = (field, value) => {
    updateQuoteDraft(draft.id, { cover: { ...draft.cover, [field]: value } });
  };
  const handleUpdateVehicle = (field, value) => {
    updateQuoteDraft(draft.id, { vehicle: { ...draft.vehicle, [field]: value } });
  };

  const handleContinue = () => {
    finalizeQuoteDraft(draft.id);
    setActivePage("AddPolicy"); // Assuming AddPolicy reads policyDraft
  };

  const renderField = (label, path, value, onChange, isAiInferred = false) => {
    const isMissing = missingFields.some(m => m === path || m.includes(path));
    
    return (
      <div className="flex flex-col gap-1.5">
        <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {label}
          {isAiInferred && <Sparkle size={12} weight="fill" className="text-purple-500" title="Inferred by AI" />}
          {isMissing && <span className="text-destructive font-semibold">* Required</span>}
        </Label>
        {path.includes("Date") || path.includes("date") || path.includes("dob") ? (
          <DateField
            value={value || ""}
            onChange={(val) => onChange(val)}
            invalid={isMissing}
          />
        ) : (
          <Input 
            value={value || ""} 
            onChange={(e) => onChange(e.target.value)} 
            className={isMissing ? "border-destructive focus-visible:ring-destructive/20" : isAiInferred ? "border-purple-200 bg-purple-50/50" : ""}
          />
        )}
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col bg-muted/20">
      <header className="flex h-14 items-center justify-between border-b bg-background px-6 shrink-0">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => setActivePage("Dashboard")} className="h-8 w-8 rounded-full">
            <ArrowLeft size={16} />
          </Button>
          <div className="font-semibold">{draft.policyType || "Quote Draft"} Review</div>
          <div className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${completionScore === 100 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
            {completionScore}% Complete
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setActivePage("Dashboard")}>
            <FloppyDisk size={16} className="mr-2" /> Save Draft
          </Button>
          <Button size="sm" onClick={handleContinue}>
            <CheckCircle size={16} className="mr-2" /> Continue Quote
          </Button>
        </div>
      </header>

      <div className="flex-1 overflow-auto p-6">
        <div className="mx-auto max-w-4xl space-y-6">

          {missingFields.length > 0 && (
            <div className="bg-destructive/10 text-destructive border border-destructive/20 rounded-lg p-4 flex gap-3 text-sm">
              <WarningCircle size={20} className="shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold mb-1">Missing Required Fields</p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {missingFields.map(m => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {draft.aiSummary && (
            <div className="bg-purple-50 text-purple-900 border border-purple-100 rounded-lg p-4 flex gap-3 text-sm">
              <Sparkle size={20} className="shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold mb-1">AI Notes</p>
                <p>{draft.aiSummary}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Client Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {renderField("Insured Name", "baseRisk.insuredName", draft.baseRisk?.insuredName, (v) => handleUpdateBaseRisk("insuredName", v), draft.source === "ai-chat")}
                {draft.clientType === "commercial" ? (
                  <>
                    {renderField("Business Name", "baseRisk.businessName", draft.baseRisk?.businessName, (v) => handleUpdateBaseRisk("businessName", v))}
                    {renderField("Business Type", "baseRisk.businessType", draft.baseRisk?.businessType, (v) => handleUpdateBaseRisk("businessType", v))}
                  </>
                ) : (
                  <>
                    {renderField("Date of Birth", "baseRisk.dateOfBirth", draft.baseRisk?.dateOfBirth, (v) => handleUpdateBaseRisk("dateOfBirth", v))}
                    {renderField("Occupation", "baseRisk.occupation", draft.baseRisk?.occupation, (v) => handleUpdateBaseRisk("occupation", v))}
                  </>
                )}
                {renderField("Phone", "baseRisk.phone", draft.baseRisk?.phone, (v) => handleUpdateBaseRisk("phone", v))}
                {renderField("Email", "baseRisk.email", draft.baseRisk?.email, (v) => handleUpdateBaseRisk("email", v))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Risk Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {draft.policyType === "Motor Vehicle" && (
                  <>
                    {renderField("Vehicle Registration", "vehicle.registrationNumber", draft.vehicle?.registrationNumber, (v) => handleUpdateVehicle("registrationNumber", v), draft.source === "ai-chat")}
                    {renderField("Make & Model", "vehicle.makeModel", draft.vehicle?.makeModel, (v) => handleUpdateVehicle("makeModel", v), draft.source === "ai-chat")}
                  </>
                )}
                {renderField("Region / Country", "region", draft.region, (v) => updateQuoteDraft(draft.id, { region: v }))}
              </CardContent>
            </Card>
            
            <Card className="md:col-span-2">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Cover Details</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {renderField("Start Date", "cover.startDate", draft.cover?.startDate, (v) => handleUpdateCover("startDate", v))}
                {renderField("End Date", "cover.endDate", draft.cover?.endDate, (v) => handleUpdateCover("endDate", v))}
                {renderField("Sum Insured", "cover.sumInsured", draft.cover?.sumInsured, (v) => handleUpdateCover("sumInsured", v))}
                {renderField("Target Premium", "cover.premiumTarget", draft.cover?.premiumTarget, (v) => handleUpdateCover("premiumTarget", v))}
              </CardContent>
            </Card>

            {/* Plugin Placeholder */}
            <Card className="md:col-span-2 opacity-50 border-dashed">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Carrier / Plugin Fields</CardTitle>
                <CardDescription>Plugin schema rendering will appear here when a specific carrier product is selected.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-sm text-muted-foreground italic">No active plugin schema.</div>
              </CardContent>
            </Card>

          </div>
        </div>
      </div>
    </div>
  );
}
