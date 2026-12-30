import { Head, router, useForm } from "@inertiajs/react";
import { useRef, useState } from "react";
import { route } from "ziggy-js";
import { AuthenticatedLayout } from "@/Components/layout";
import {
    Card, CardContent, CardDescription, CardHeader, CardTitle,
    Button, Badge, Input, Label,
} from "@/Components/ui";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/Components/ui";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/Components/ui";
import {
    CalendarClock, Save, Crown, Users, ShoppingBag, Wallet,
    Download, FileSpreadsheet, CheckCircle2, AlertTriangle, XCircle,
} from "lucide-react";
import { formatBDT, cn } from "@/lib/utils";
import { toast } from "sonner";
import { PageTransition } from "@/Components/common";

interface Director {
    id: number; name: string; is_my: boolean; due: number; has_ledger: boolean;
}
interface Investor {
    id: number; investor_code: string; name: string; reference: string | null; deed_ratio: string;
    capital_due: number; profit_due: number; has_capital_ledger: boolean; has_profit_ledger: boolean;
}
interface Sector {
    id: number; name: string;
    capital_due: number; profit_due: number; has_capital_ledger: boolean; has_profit_ledger: boolean;
}
interface ImportResults {
    investors_processed: number;
    investors_skipped: number;
    total_capital: number;
    total_profit: number;
    warnings: string[];
    errors: string[];
}
interface Props {
    directors: Director[];
    investors: Investor[];
    sectors: Sector[];
    totals: {
        investor_capital: number; investor_profit: number;
        sector_capital: number; sector_profit: number; director_due: number;
    };
    canEdit: boolean;
    flash?: { importResults?: ImportResults };
}

export default function OpeningBalancesIndex({ directors, investors, sectors, totals, canEdit, flash }: Props) {
    const [tab, setTab] = useState("my");

    // Director form
    const [directorDue, setDirectorDue] = useState<Record<number, string>>({});
    const directorForm = useForm({});

    // Investor forms
    const [investorCapital, setInvestorCapital] = useState<Record<number, string>>({});
    const [investorProfit, setInvestorProfit] = useState<Record<number, string>>({});

    // Sector forms
    const [sectorCapital, setSectorCapital] = useState<Record<number, string>>({});
    const [sectorProfit, setSectorProfit] = useState<Record<number, string>>({});

    // Initialize state from props
    useState(() => {
        directors.forEach(d => { directorDue[d.id] = String(d.due); });
        investors.forEach(i => { investorCapital[i.id] = String(i.capital_due); investorProfit[i.id] = String(i.profit_due); });
        sectors.forEach(s => { sectorCapital[s.id] = String(s.capital_due); sectorProfit[s.id] = String(s.profit_due); });
    });

    // Excel import (investors tab)
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [importing, setImporting] = useState(false);
    const importResults = flash?.importResults;

    const handleTemplateDownload = () => {
        window.open(route("opening.investors.template"), "_blank");
        toast.success("Downloading template…");
    };

    const handleImport = (e: React.FormEvent) => {
        e.preventDefault();
        const file = fileInputRef.current?.files?.[0];
        if (!file) {
            toast.error("Please select a file to upload");
            return;
        }

        setImporting(true);

        const formData = new FormData();
        formData.append("file", file);

        router.post(route("opening.investors.import"), formData, {
            preserveScroll: true,
            forceFormData: true,
            onSuccess: (page) => {
                setImporting(false);
                if (fileInputRef.current) fileInputRef.current.value = "";
                toast.success("Opening balances imported");
                // Re-sync the table inputs from the refreshed page props.
                const updated = (page.props as { investors?: Investor[] }).investors;
                if (updated) {
                    setInvestorCapital(Object.fromEntries(updated.map(i => [i.id, String(i.capital_due)])));
                    setInvestorProfit(Object.fromEntries(updated.map(i => [i.id, String(i.profit_due)])));
                }
            },
            onError: (errors) => {
                setImporting(false);
                toast.error(errors.file || "Import failed");
            },
        });
    };

    const handleDirectorSave = (director: Director) => {
        const due = parseFloat(directorDue[director.id] ?? "0") || 0;
        router.put(route("opening.director.update", director.id), { due }, {
            preserveScroll: true,
            onSuccess: () => toast.success(`${director.name} opening balance updated`),
            onError: () => toast.error("Failed to update director balance"),
        });
    };

    const handleInvestorsSave = () => {
        const items = investors.map(i => ({
            id: i.id,
            capital_due: parseFloat(investorCapital[i.id] ?? "0") || 0,
            profit_due: parseFloat(investorProfit[i.id] ?? "0") || 0,
        }));
        router.put(route("opening.investors.update"), { items }, {
            preserveScroll: true,
            onSuccess: () => toast.success(`${items.length} investor opening balances saved`),
            onError: () => toast.error("Failed to save investor balances"),
        });
    };

    const handleSectorsSave = () => {
        const items = sectors.map(s => ({
            id: s.id,
            capital_due: parseFloat(sectorCapital[s.id] ?? "0") || 0,
            profit_due: parseFloat(sectorProfit[s.id] ?? "0") || 0,
        }));
        router.put(route("opening.sectors.update"), { items }, {
            preserveScroll: true,
            onSuccess: () => toast.success(`${items.length} sector opening balances saved`),
            onError: () => toast.error("Failed to save sector balances"),
        });
    };

    return (
        <AuthenticatedLayout title="Opening Balances">
            <Head title="Opening Balances" />

            <PageTransition><div className="space-y-6">
                {/* Header */}
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary-soft flex items-center justify-center">
                        <CalendarClock className="size-5 text-primary" />
                    </div>
                    <div>
                        <h1 className="font-display text-2xl font-bold tracking-tight">Opening Balances</h1>
                        <p className="text-sm text-muted">Initialize due ledgers for M/Y, investors, and sectors</p>
                    </div>
                </div>

                {/* Totals summary */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                    <TotalCard icon={Users} label="Investor Capital" value={formatBDT(totals.investor_capital)} tone="primary" />
                    <TotalCard icon={Wallet} label="Investor Profit Due" value={formatBDT(totals.investor_profit)} tone="accent" />
                    <TotalCard icon={ShoppingBag} label="Sector Capital" value={formatBDT(totals.sector_capital)} tone="info" />
                    <TotalCard icon={Wallet} label="Sector Profit Due" value={formatBDT(totals.sector_profit)} tone="warning" />
                    <TotalCard icon={Crown} label="M/Y Due" value={formatBDT(totals.director_due)} tone="success" />
                </div>

                <Tabs value={tab} onValueChange={setTab}>
                    <TabsList>
                        <TabsTrigger value="my"><Crown className="size-4 mr-1.5" /> M/Y</TabsTrigger>
                        <TabsTrigger value="investors"><Users className="size-4 mr-1.5" /> Investors</TabsTrigger>
                        <TabsTrigger value="sectors"><ShoppingBag className="size-4 mr-1.5" /> Sectors</TabsTrigger>
                    </TabsList>

                    {/* === M/Y (Director) tab === */}
                    <TabsContent value="my">
                        <Card>
                            <CardHeader>
                                <CardTitle>M/Y Opening Balances</CardTitle>
                                <CardDescription>Set the opening due for each managing partner (director).</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {directors.map(d => (
                                    <div key={d.id} className="flex items-center gap-4 p-4 rounded-lg border border-border">
                                        <div className="size-10 rounded-lg bg-surface-2 flex items-center justify-center">
                                            <Crown className={cn("size-5", d.is_my ? "text-accent" : "text-muted")} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-medium flex items-center gap-2">
                                                {d.name}
                                                {d.is_my && <Badge variant="accent">Primary M/Y</Badge>}
                                            </p>
                                            <p className="text-xs text-muted">
                                                Current: {formatBDT(d.due)}
                                                {!d.has_ledger && " · No ledger yet (will be created)"}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Label className="text-xs text-muted">Due</Label>
                                            <Input
                                                type="number"
                                                step="0.01"
                                                value={directorDue[d.id] ?? ""}
                                                onChange={(e) => setDirectorDue(prev => ({ ...prev, [d.id]: e.target.value }))}
                                                disabled={!canEdit}
                                                className="w-40 font-num text-right"
                                            />
                                            <Button size="sm" variant="outline" onClick={() => handleDirectorSave(d)} disabled={!canEdit}>
                                                <Save className="size-3.5" />
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    </TabsContent>

                    {/* === Investors tab === */}
                    <TabsContent value="investors">
                        {/* Excel import — matches rows by Investor ID (i01 …) + Name */}
                        <Card className="mb-6">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <FileSpreadsheet className="size-5 text-primary" />
                                    Excel Import
                                </CardTitle>
                                <CardDescription>
                                    Bulk-import investor opening balances from Excel. The template lists every
                                    investor with their unique ID (<span className="font-num">i01, i02, i03…</span>) and name —
                                    rows are matched automatically, ID first, name as fallback.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-end gap-4">
                                    <div className="flex-1 space-y-2">
                                        <Label htmlFor="opening-import-file">Select Excel file (.xlsx)</Label>
                                        <Input
                                            ref={fileInputRef}
                                            id="opening-import-file"
                                            type="file"
                                            accept=".xlsx,.xls"
                                            disabled={!canEdit || importing}
                                            className="block w-full text-sm text-muted file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:font-medium file:bg-primary file:text-primary-foreground hover:file:bg-primary/90 cursor-pointer"
                                        />
                                        <p className="text-xs text-muted">
                                            Blank Capital/Profit cells keep the current value; only filled cells are updated.
                                        </p>
                                    </div>
                                    <div className="flex gap-2">
                                        <Button variant="outline" onClick={handleTemplateDownload} disabled={!canEdit}>
                                            <Download className="size-4" /> Download Template
                                        </Button>
                                        <Button onClick={handleImport} disabled={!canEdit || importing}>
                                            {importing ? (
                                                <>
                                                    <span className="size-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                                                    Importing…
                                                </>
                                            ) : (
                                                <>
                                                    <FileSpreadsheet className="size-4" /> Import
                                                </>
                                            )}
                                        </Button>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Import results (shown after an upload) */}
                        {importResults && (
                            <Card className="mb-6 border-2 border-primary/30">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2">
                                        <CheckCircle2 className="size-5 text-success" />
                                        Import Results
                                    </CardTitle>
                                    <CardDescription>
                                        {importResults.investors_processed} investor(s) processed ·
                                        {" "}<span className="font-num">{formatBDT(importResults.total_capital)}</span> capital ·
                                        {" "}<span className="font-num">{formatBDT(importResults.total_profit)}</span> profit due
                                        {importResults.investors_skipped > 0 && ` · ${importResults.investors_skipped} row(s) skipped`}
                                    </CardDescription>
                                </CardHeader>
                                {(importResults.warnings.length > 0 || importResults.errors.length > 0) && (
                                    <CardContent className="space-y-3">
                                        {importResults.warnings.length > 0 && (
                                            <div className="rounded-lg border border-warning/40 bg-warning/5 p-3 space-y-1">
                                                {importResults.warnings.map((w, i) => (
                                                    <p key={`w-${i}`} className="text-sm text-warning flex items-start gap-2">
                                                        <AlertTriangle className="size-4 mt-0.5 shrink-0" /> {w}
                                                    </p>
                                                ))}
                                            </div>
                                        )}
                                        {importResults.errors.length > 0 && (
                                            <div className="rounded-lg border border-danger/40 bg-danger/5 p-3 space-y-1">
                                                {importResults.errors.map((e, i) => (
                                                    <p key={`e-${i}`} className="text-sm text-danger flex items-start gap-2">
                                                        <XCircle className="size-4 mt-0.5 shrink-0" /> {e}
                                                    </p>
                                                ))}
                                            </div>
                                        )}
                                    </CardContent>
                                )}
                            </Card>
                        )}

                        <Card>
                            <CardHeader>
                                <div className="flex items-center justify-between">
                                    <div>
                                        <CardTitle>Investor Opening Balances</CardTitle>
                                        <CardDescription>Set capital + profit due for each investor. Save all at once.</CardDescription>
                                    </div>
                                    <Button onClick={handleInvestorsSave} disabled={!canEdit}>
                                        <Save className="size-4" /> Save All
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent className="p-0">
                                <div className="rounded-lg border border-border overflow-x-auto">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Investor</TableHead>
                                                <TableHead>Tier</TableHead>
                                                <TableHead className="text-right">Capital Due</TableHead>
                                                <TableHead className="text-right">Profit Due</TableHead>
                                                <TableHead className="text-center">Ledger</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {investors.map(inv => (
                                                <TableRow key={inv.id}>
                                                    <TableCell className="font-medium">
                                                        <Badge variant="outline" className="font-num mr-2">{inv.investor_code}</Badge>
                                                        {inv.name}
                                                        {inv.reference && <span className="text-xs text-muted ml-2">({inv.reference})</span>}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant={inv.deed_ratio === "100" ? "success" : inv.deed_ratio === "80" ? "warning" : "info"}>
                                                            {inv.deed_ratio}%
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="p-2">
                                                        <Input
                                                            type="number"
                                                            step="0.01"
                                                            value={investorCapital[inv.id] ?? ""}
                                                            onChange={(e) => setInvestorCapital(prev => ({ ...prev, [inv.id]: e.target.value }))}
                                                            disabled={!canEdit}
                                                            className="text-right font-num w-32"
                                                        />
                                                    </TableCell>
                                                    <TableCell className="p-2">
                                                        <Input
                                                            type="number"
                                                            step="0.01"
                                                            value={investorProfit[inv.id] ?? ""}
                                                            onChange={(e) => setInvestorProfit(prev => ({ ...prev, [inv.id]: e.target.value }))}
                                                            disabled={!canEdit}
                                                            className="text-right font-num w-32"
                                                        />
                                                    </TableCell>
                                                    <TableCell className="text-center">
                                                        {inv.has_capital_ledger ? (
                                                            <Badge variant="success">Set</Badge>
                                                        ) : (
                                                            <Badge variant="outline">New</Badge>
                                                        )}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    {/* === Sectors tab === */}
                    <TabsContent value="sectors">
                        <Card>
                            <CardHeader>
                                <div className="flex items-center justify-between">
                                    <div>
                                        <CardTitle>Sector Opening Balances</CardTitle>
                                        <CardDescription>Set capital + profit due for each sector. Save all at once.</CardDescription>
                                    </div>
                                    <Button onClick={handleSectorsSave} disabled={!canEdit}>
                                        <Save className="size-4" /> Save All
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent className="p-0">
                                <div className="rounded-lg border border-border overflow-x-auto">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Sector</TableHead>
                                                <TableHead className="text-right">Capital Due</TableHead>
                                                <TableHead className="text-right">Profit Due</TableHead>
                                                <TableHead className="text-center">Ledger</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {sectors.map(sec => (
                                                <TableRow key={sec.id}>
                                                    <TableCell className="font-medium">{sec.name}</TableCell>
                                                    <TableCell className="p-2">
                                                        <Input
                                                            type="number"
                                                            step="0.01"
                                                            value={sectorCapital[sec.id] ?? ""}
                                                            onChange={(e) => setSectorCapital(prev => ({ ...prev, [sec.id]: e.target.value }))}
                                                            disabled={!canEdit}
                                                            className="text-right font-num w-32"
                                                        />
                                                    </TableCell>
                                                    <TableCell className="p-2">
                                                        <Input
                                                            type="number"
                                                            step="0.01"
                                                            value={sectorProfit[sec.id] ?? ""}
                                                            onChange={(e) => setSectorProfit(prev => ({ ...prev, [sec.id]: e.target.value }))}
                                                            disabled={!canEdit}
                                                            className="text-right font-num w-32"
                                                        />
                                                    </TableCell>
                                                    <TableCell className="text-center">
                                                        {sec.has_capital_ledger ? (
                                                            <Badge variant="success">Set</Badge>
                                                        ) : (
                                                            <Badge variant="outline">New</Badge>
                                                        )}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>
                </Tabs>
            </div></PageTransition>
        </AuthenticatedLayout>
    );
}

function TotalCard({ icon: Icon, label, value, tone }: { icon: typeof Users; label: string; value: string; tone: string }) {
    return (
        <Card>
            <CardContent className="p-4">
                <div className={cn("size-9 rounded-lg flex items-center justify-center bg-${tone}-soft")}>
                    <Icon className={cn("size-4 text-${tone}")} />
                </div>
                <p className="text-xs text-muted mt-3">{label}</p>
                <p className="font-num text-lg font-semibold mt-1">{value}</p>
            </CardContent>
        </Card>
    );
}
