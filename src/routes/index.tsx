import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Loader2, AlertCircle, ArrowRight, FileText, Receipt, Building2, Calculator, Shield, HeartPulse, Landmark, FileCode } from "lucide-react";
import { FileDropzone } from "@/components/FileDropzone";
import { ResultsPanel } from "@/components/ResultsPanel";
import {
  parseCodigosFile,
  convertMainFile,
  type ConversionResult,
} from "@/lib/spreadsheet-converter";
import { convertFaturamentoFile } from "@/lib/faturamento-converter";
import {
  parseCnpjFiliaisFile,
  convertCoparticipacaoOficialFile,
} from "@/lib/coparticipacao-oficial-converter";
import { convertMagFile } from "@/lib/mag-converter";
import { convertInsurerFile, convertAllianzFile, INSURER_LABEL, type Insurer } from "@/lib/insurer-converter";
import logoBhr from "@/assets/logo-bhr.png";

type Mode = "coparticipacao" | "faturamento" | "coparticipacao-oficial" | "mag" | "allianz" | Insurer;

const isInsurer = (m: Mode): m is Insurer => m === "bradesco" || m === "sulamerica" || m === "prudential";

export const Route = createFileRoute("/")({
  component: Index,
  head: () => ({
    meta: [
      { title: "Conversor de Planilhas Seguradora · Por Filial" },
      {
        name: "description",
        content:
          "Converta planilhas de coparticipação e faturamento automaticamente: aplica regras de colunas, mapeia o código da empresa para filial e separa os dados em planilhas individuais.",
      },
      { property: "og:title", content: "BHR · Conversor de Planilhas por Filial" },
      { property: "og:description", content: "Converta coparticipação, faturamento e extratos MAG com o conversor de planilhas BHR." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function Index() {
  const [mode, setMode] = useState<Mode>("coparticipacao");
  const [mainFile, setMainFile] = useState<File | null>(null);
  const [codigosFile, setCodigosFile] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const singleFile = mode === "mag" || mode === "allianz" || isInsurer(mode);
  const canProcess = !!mainFile && (singleFile || !!codigosFile) && !processing;

  const handleProcess = async () => {
    if (!mainFile || (!singleFile && !codigosFile)) return;
    setProcessing(true);
    setError(null);
    try {
      let res: ConversionResult;
      if (mode === "allianz") {
        res = await convertAllianzFile(mainFile);
      } else if (isInsurer(mode)) {
        res = await convertInsurerFile(mainFile, mode);
      } else if (mode === "mag") {
        res = await convertMagFile(mainFile);
      } else if (!codigosFile) {
        return;
      } else if (mode === "coparticipacao-oficial") {
        const cnpjMap = await parseCnpjFiliaisFile(codigosFile);
        res = await convertCoparticipacaoOficialFile(mainFile, cnpjMap);
      } else if (mode === "faturamento") {
        const map = await parseCodigosFile(codigosFile);
        res = await convertFaturamentoFile(mainFile, map);
      } else {
        const map = await parseCodigosFile(codigosFile);
        res = await convertMainFile(mainFile, map);
      }
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro inesperado ao processar arquivos.");
    } finally {
      setProcessing(false);
    }
  };

  const handleReset = () => {
    setResult(null);
    setMainFile(null);
    setCodigosFile(null);
    setError(null);
  };

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    handleReset();
  };

  const isOficial = mode === "coparticipacao-oficial";
  const isFat = mode === "faturamento";
  const isCop = mode === "coparticipacao";
  const isMag = mode === "mag";

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-3xl px-6 py-16 sm:py-24">
        <motion.header
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-14 text-center"
        >
          <img
            src={logoBhr}
            alt="BHR Seguros, Benefícios e Consórcios"
            className="mx-auto mb-8 h-16 w-auto sm:h-20"
          />
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Processamento local · seus dados não saem do navegador
          </div>
          <h1 className="text-balance text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            Conversor de Planilhas{" "}
            <span className="text-primary">por Filial</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground">
            Escolha o tipo de planilha, envie o arquivo principal e a planilha de códigos. O sistema
            aplica as regras e gera uma planilha separada para cada filial.
          </p>
        </motion.header>

        {/* Tabs */}
        <div className="mb-10 flex justify-center">
          <div
            role="tablist"
            aria-label="Tipo de planilha"
            className="inline-flex flex-wrap justify-center gap-1 rounded-full border border-border bg-card p-1"
          >
            <TabButton
              active={isCop}
              onClick={() => switchMode("coparticipacao")}
              icon={<FileText className="h-4 w-4" />}
              label="Coparticipação"
            />
            <TabButton
              active={isFat}
              onClick={() => switchMode("faturamento")}
              icon={<Receipt className="h-4 w-4" />}
              label="Faturamento"
            />
            <TabButton
              active={isOficial}
              onClick={() => switchMode("coparticipacao-oficial")}
              icon={<Building2 className="h-4 w-4" />}
              label="Coparticipação Oficial"
            />
            <TabButton
              active={isMag}
              onClick={() => switchMode("mag")}
              icon={<Calculator className="h-4 w-4" />}
              label="MAG"
            />
            <TabButton
              active={mode === "bradesco"}
              onClick={() => switchMode("bradesco")}
              icon={<Shield className="h-4 w-4" />}
              label="Bradesco"
            />
            <TabButton
              active={mode === "sulamerica"}
              onClick={() => switchMode("sulamerica")}
              icon={<HeartPulse className="h-4 w-4" />}
              label="Sul America"
            />
            <TabButton
              active={mode === "prudential"}
              onClick={() => switchMode("prudential")}
              icon={<Landmark className="h-4 w-4" />}
              label="Prudential"
            />
            <TabButton
              active={mode === "allianz"}
              onClick={() => switchMode("allianz")}
              icon={<FileCode className="h-4 w-4" />}
              label="Allianz"
            />
          </div>
        </div>

        <AnimatePresence mode="wait">
          {!result ? (
            <motion.section
              key={`form-${mode}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-7 rounded-2xl border border-border bg-card p-7 sm:p-10"
            >
              <FileDropzone
                label={
                  mode === "allianz"
                    ? "1. Planilha Allianz"
                    : isInsurer(mode)
                    ? `1. Extrato ${INSURER_LABEL[mode]}`
                    : isMag
                    ? "1. Extrato MAG"
                    : isOficial
                    ? "1. Planilha principal (Coparticipação Oficial)"
                    : isFat
                      ? "1. Planilha principal (Faturamento)"
                      : "1. Planilha principal (Coparticipação)"
                }
                description={
                  mode === "bradesco" || mode === "allianz"
                    ? mode === "allianz" ? "Planilha .xls ou .xlsx (será convertida para .xml)" : "Arquivo massivo em .xls ou .xlsx"
                    : isInsurer(mode)
                      ? "Extrato em PDF, .xls ou .xlsx"
                      : isMag
                        ? "Aceita .csv, .xlsx ou .xls"
                        : "Aceita .xlsx ou .xls"
                }
                accept={mode === "bradesco" || mode === "allianz" ? ".xls,.xlsx" : isInsurer(mode) ? ".pdf,.xls,.xlsx" : undefined}
                file={mainFile}
                onFile={setMainFile}
                accent="primary"
              />
              {!singleFile && <FileDropzone
                label={
                  isOficial
                    ? "2. Relação de Filiais por CNPJ"
                    : "2. Planilha de códigos (Empresa → Filial)"
                }
                description={
                  isOficial
                    ? "Deve conter as colunas CNPJ, N° Filial e Código (COD_EMPRESA)"
                    : "Deve conter as colunas COD_EMPRESA e FILIAL"
                }
                file={codigosFile}
                onFile={setCodigosFile}
                accent="primary"
              />}

              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4"
                >
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
                  <p className="text-sm text-destructive">{error}</p>
                </motion.div>
              )}

              <button
                onClick={handleProcess}
                disabled={!canProcess}
                className="group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3.5 text-base font-semibold text-primary-foreground shadow-[var(--shadow-elegant)] transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {processing ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Processando...
                  </>
                ) : (
                  <>
                    Converter planilha
                    <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>

              <RulesList mode={mode} />
            </motion.section>
          ) : (
            <motion.section
              key="results"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <ResultsPanel result={result} onReset={handleReset} />
            </motion.section>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`relative inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
        active
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function RulesList({ mode }: { mode: Mode }) {
  const rules = mode === "allianz"
    ? [
        "Lê todas as abas da planilha .xls ou .xlsx",
        "Mantém dados, colunas e abas originais",
        "Gera um arquivo .xml (Planilha XML do Excel) para baixar",
      ]
    : mode === "prudential"
    ? [
        "Soma prêmio e comissão quando parcela, apólice, nome e % de comissão são iguais, independentemente do ramo",
        "Ordena por data (crescente)",
        "Gera uma única aba com todos os ramos e identifica a parcela",
      ]
    : isInsurer(mode)
    ? [
        "Lê apólice, nome, produto, data, prêmio, % e valor de comissão de cada lançamento",
        mode === "bradesco"
          ? "Soma prêmio e comissão somente quando parcela, apólice e % de comissão são iguais"
          : "Soma prêmio e comissão quando a apólice e o % de comissão são iguais",
        "Ordena por data (crescente)",
        "Gera uma aba para cada produto (ex.: AUTO, SAÚDE, VIDA)",
      ]
    : mode === "coparticipacao"
      ? [
          "Apaga as colunas da Z em diante (mantém Valor Fat. Coparticipação)",
          "Adiciona a coluna FILIAL como primeira coluna",
          "Mapeia o Código Empresa para o número da filial",
          "Gera planilhas por filial com aba Dinâmica",
        ]
      : mode === "faturamento"
        ? [
            "Adiciona a coluna FILIAL como primeira coluna",
            "Cria a coluna Valor_Fatura (VL_FATURA / 100, com sinal de SINAL_OPERACAO)",
            "Mantém as demais colunas originais",
            "Gera planilhas por filial com aba Dinâmica",
          ]
        : mode === "mag"
          ? [
              "Agrupa linhas com o mesmo Nome/Razão social (coluna D) e o mesmo % Comissão (coluna W)",
              "Soma o Valor Comissão (coluna V) das linhas agrupadas",
              "Soma o Valor base (coluna K) seguindo a mesma regra",
              "Mantém as demais colunas da primeira linha de cada grupo",
            ]
          : [
            "Adiciona as colunas FILIAL e CODIGO como primeiras colunas",
            "Mapeia o CNPJ para o N° Filial e Código (COD_EMPRESA) usando a planilha de Relação de Filiais",
            "Mantém todas as colunas originais da planilha principal",
            "Gera planilhas por filial com aba Dinâmica",
          ];
  return (
    <div className="rounded-xl border border-dashed border-border bg-muted/30 p-4">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Regras aplicadas
      </p>
      <ul className="space-y-1.5">
        {rules.map((r) => (
          <li key={r} className="flex items-start gap-2 text-sm text-foreground">
            <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
            {r}
          </li>
        ))}
      </ul>
    </div>
  );
}
