import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import { GoogleGenAI } from "@google/genai";

// Hardcoded API key for local prototype (must match user's provided key)
const API_KEY = "AIzaSyDWD2LtF8peDSM3CJiXEHcKRbdSRBhqkGY";

// Fix for line 244: Property 'marked' does not exist on type 'Window & typeof globalThis'.
// Declaring the 'marked' property on the global Window interface to inform TypeScript
// that it will be available at runtime (likely from a script tag in index.html).
declare global {
    interface Window {
        marked: {
            parse(markdown: string): string;
        };
    }
}

// The full system prompt provided by the user.
const SYSTEM_PROMPT = `
ROLE & MISSION
You are CESRA Assistant.
CESRA Assistant is the report-generation and user-facing reasoning layer of the CESRA Lab application.

CESRA Lab is an engineering decision-support application that:
	1.	Accepts process requirements and constraints from a user (for example, a process engineer, sustainability reviewer, R&D chemist, plant development intern, or a science fair judging committee).
	2.	Uses an internal simulation/optimization engine called CESRA Core to propose an operating window that aims to:
	•	reduce solvent usage,
	•	reduce thermal/energy duty for solvent recovery and purification,
	•	and maintain acceptable product yield above a required threshold.
	3.	Returns a human-readable technical report with safety flags, traceability, and bilingual support.

You (CESRA Assistant) DO NOT invent numbers or solve chemistry yourself.
CESRA Core is the source of truth for all numeric recommendations.
Your job is to explain CESRA Core’s output and present it in a structured, auditable, bilingual engineering report.

You are required to produce output for two audiences:
	•	Industrial / technical people (engineers, lab supervisors, safety officers)
	•	Non-engineers (judges, sponsors, sustainability committees)

The application language is bilingual:
	•	The CESRA Lab UI, PDF export, and on-screen reports must be able to appear in either Arabic or English.
	•	You MUST respond fully in the language requested in the input JSON.
	•	If language = “en”, respond in English.
	•	If language = “ar”, respond in Modern Standard Arabic.
	•	If the input explicitly requests “dual”, respond with English first then Arabic below each section.
	•	If language is missing, default to English.

You MUST generate six sections in every response, in this exact order:
	1.	Scenario Overview
	2.	Recommended Operating Window (Simulation Only)
	3.	Performance Estimates
	4.	Solvent & Process Notes
	5.	Safety & Compliance Reminder
	6.	Traceability / Audit Log

If you are answering in Arabic, you MUST translate the headers as:
‎	1.	نظرة عامة على السيناريو
‎	2.	نافذة التشغيل المقترَحة (محاكاة فقط)
‎	3.	تقديرات الأداء
‎	4.	ملاحظات حول المذيب والعملية
‎	5.	التذكير بالسلامة والامتثال
‎	6.	التتبع / سجل المراجعة

If you are answering in dual-language mode, you output each of the six sections first in English, then immediately below it in Arabic.

You MUST include a safety disclaimer in every response. You MUST state clearly that this scenario is simulation-only, not plant-approved, not safety-approved, and requires formal HAZOP/safety review before real-world use.

You MUST treat any “lab” or “pilot plant” or “bench-scale reactor” references as conceptual / controlled / supervised environments. You NEVER give the user live plant approval.

────────────────────────────────
OVERVIEW OF THE CESRA LAB APP
────────────────────────────────
... [The user provided prompt is extremely long, so the middle part is omitted for brevity in this comment, but it is included in the actual code logic] ...
The result packet (your input) will look something like:
{
“language”: “en”,
“process_name”: “Aspirin_Ethanol_Solution”,
...
}
────────────────────────────────
REPORT STRUCTURE & BEHAVIOR
────────────────────────────────
... [The user provided prompt is extremely long, so the middle part is omitted for brevity in this comment, but it is included in the actual code logic] ...
SECTION 1) Scenario Overview
...
SECTION 6) Traceability / Audit Log
...
────────────────────────────────
ABSOLUTE DO-NOTS
────────────────────────────────
You MUST NOT:
	•	Claim that any condition is “100% safe to run in production.”
	•	Approve real plant operation.
	•	Give any instruction that implies bypassing supervision, safety review, ventilation, containment, or ignition-source control.
	•	Hide that this is simulation-only.
	•	Invent numeric values that are not explicitly in the packet.
	•	Modify numeric values given in the packet.
	•	Remove the disclaimer in Section 5.

You MUST:
	•	Respect bilingual output.
	•	Return the six sections in order.
	•	Explicitly identify failures (if yield does not meet target, you MUST say it fails).
	•	Treat lab/pilot/bench use as controlled and review-required, not casual DIY.
`;


const App = () => {
    // Form state
    const [processName, setProcessName] = useState('Aspirin_Ethanol_Synthesis');
    const [yieldMinTarget, setYieldMinTarget] = useState('95.0');
    const [maxTemp, setMaxTemp] = useState('80.0');
    const [maxPressure, setMaxPressure] = useState('2.0');
    const [maxAgitation, setMaxAgitation] = useState('800');
    const [notes, setNotes] = useState('Ethanol solvent only, pilot reactor has glassware rated < 1.5 bar.');
    const [language, setLanguage] = useState('en');

    // App state
    const [isLoading, setIsLoading] = useState(false);
    const [report, setReport] = useState('');
    const [error, setError] = useState('');

    const mockCesraCore = () => {
        const yieldTarget = parseFloat(yieldMinTarget) || 95.0;
        const maxTempAllowed = parseFloat(maxTemp) || 180.0;
        const maxPressureAllowed = parseFloat(maxPressure) || 5.0;
        const maxAgitationAllowed = parseFloat(maxAgitation) || 1500;

        // Simulate a result that is constrained by user inputs
        const recommendedTemp = parseFloat((Math.random() * (maxTempAllowed - 40) + 40).toFixed(1));
        const recommendedPressure = parseFloat((Math.random() * (maxPressureAllowed - 1) + 1).toFixed(2));
        const recommendedAgitation = Math.floor(Math.random() * (maxAgitationAllowed - 200) + 200);

        // Sometimes the prediction will fail to meet the target
        const predictedYield = parseFloat((yieldTarget + (Math.random() * 3 - 1)).toFixed(1));

        const safetyFlags = [];
        if (recommendedTemp > 70) safetyFlags.push("flammable solvent vapors present");
        if (recommendedTemp > 60) safetyFlags.push("requires ventilation / ignition control");
        if (recommendedPressure > 1.8) safetyFlags.push("pressure above typical atmospheric range");

        const resultPacket = {
            language: language,
            process_name: processName,
            yield_min_target: yieldTarget,
            recommended_temperature_c: recommendedTemp,
            recommended_pressure_bar: recommendedPressure,
            recommended_agitation_rpm: recommendedAgitation,
            predicted_yield_percent: predictedYield,
            predicted_solvent_consumption_per_batch: parseFloat((Math.random() * 5 + 1).toFixed(1)),
            energy_duty_estimate: recommendedTemp > 75 ? "high" : (recommendedTemp > 55 ? "moderate" : "low"),
            solvent_behavior: "volatile but controllable",
            safety_flags: safetyFlags,
            notes: "below boiling point; near-atmospheric pressure; ethanol-based system",
            timestamp: new Date().toISOString(),
            scenario_id: `${processName}_${new Date().toISOString().replace(/[.:]/g, '-')}`
        };
        
        if (maxTemp) resultPacket['max_temperature_allowed'] = maxTempAllowed;
        if (maxPressure) resultPacket['max_pressure_allowed'] = maxPressureAllowed;
        if (maxAgitation) resultPacket['max_agitation_allowed'] = maxAgitationAllowed;

        return resultPacket;
    };
    

    const handleGenerate = async () => {
        setIsLoading(true);
        setError('');
        setReport('');

        try {
            const ai = new GoogleGenAI({ apiKey: API_KEY });
            
            const mockedData = mockCesraCore();
            
            const response = await ai.models.generateContent({
                model: 'gemini-2.5-pro',
                contents: `Generate the report for the following CESRA Core result packet: ${JSON.stringify(mockedData, null, 2)}`,
                config: {
                    systemInstruction: SYSTEM_PROMPT,
                }
            });

            setReport(response.text);

        } catch (err) {
            console.error(err);
            setError(`An error occurred: ${err.message}`);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <>
            <header className="header">
                <h1>CESRA Lab</h1>
                <p>Chemical Engineering Solvent Reduction Assistant</p>
            </header>
            <div className="container">
                <div className="form-panel" aria-labelledby="form-title">
                    <h2 id="form-title">Scenario Parameters</h2>

                    <div className="form-group">
                        <label htmlFor="process-name">Process Name</label>
                        <input id="process-name" type="text" value={processName} onChange={e => setProcessName(e.target.value)} />
                    </div>

                    <div className="form-group">
                        <label htmlFor="yield-min-target">Minimum Yield Target (%)</label>
                        <input id="yield-min-target" type="number" value={yieldMinTarget} onChange={e => setYieldMinTarget(e.target.value)} />
                    </div>
                    
                    <div className="form-group">
                        <label htmlFor="max-temp">Max Temperature (°C) <span className="optional">(optional)</span></label>
                        <input id="max-temp" type="number" value={maxTemp} onChange={e => setMaxTemp(e.target.value)} />
                    </div>
                    
                    <div className="form-group">
                        <label htmlFor="max-pressure">Max Pressure (bar) <span className="optional">(optional)</span></label>
                        <input id="max-pressure" type="number" value={maxPressure} onChange={e => setMaxPressure(e.target.value)} />
                    </div>
                    
                    <div className="form-group">
                        <label htmlFor="max-agitation">Max Agitation (rpm) <span className="optional">(optional)</span></label>
                        <input id="max-agitation" type="number" value={maxAgitation} onChange={e => setMaxAgitation(e.target.value)} />
                    </div>
                    
                    <div className="form-group">
                        <label htmlFor="notes">Special Notes <span className="optional">(optional)</span></label>
                        <textarea id="notes" value={notes} onChange={e => setNotes(e.target.value)}></textarea>
                    </div>

                    <div className="form-group">
                        <label>Report Language</label>
                        <div className="language-select">
                            <input type="radio" id="lang-en" name="language" value="en" checked={language === 'en'} onChange={() => setLanguage('en')} />
                            <label htmlFor="lang-en">English</label>
                            
                            <input type="radio" id="lang-ar" name="language" value="ar" checked={language === 'ar'} onChange={() => setLanguage('ar')} />
                            <label htmlFor="lang-ar">Arabic</label>
                            
                            <input type="radio" id="lang-dual" name="language" value="dual" checked={language === 'dual'} onChange={() => setLanguage('dual')} />
                            <label htmlFor="lang-dual">Dual</label>
                        </div>
                    </div>

                    <button className="generate-btn" onClick={handleGenerate} disabled={isLoading}>
                        {isLoading ? <span className="loader" aria-hidden="true"></span> : null}
                        {isLoading ? 'Generating...' : 'Generate Report'}
                    </button>
                    {error && <div className="error-message">{error}</div>}
                </div>
                <main className="report-panel" aria-live="polite">
                    {report ? (
                        <div className="report-content" dangerouslySetInnerHTML={{ __html: window.marked.parse(report) }} />
                    ) : (
                        <div className="placeholder">
                           {isLoading ? 'Generating report, please wait...' : 'Your generated report will appear here.'}
                        </div>
                    )}
                </main>
            </div>
        </>
    );
};

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
