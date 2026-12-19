"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-sm md:text-base text-amber-300 border border-slate-700"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return (
        <strong key={idx} className="font-bold text-[#F8FAFC]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div className="my-5 overflow-hidden rounded-2xl border border-slate-700 bg-[#090B10]">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-2.5 text-sm text-slate-300">
        <span className="font-mono uppercase tracking-wider font-semibold">
          {lang || "snippet"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-sm font-medium text-slate-100 hover:bg-slate-700 transition-colors"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-400" />
              <span className="text-emerald-300">已複製</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" />
              <span>複製程式碼</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-5 font-mono text-sm md:text-base leading-relaxed text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownRenderer({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const elements: React.ReactNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      elements.push(
        <CodeBlock key={`code-${i}`} lang={lang} code={codeLines.join("\n")} />
      );
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(line.trim())) {
      elements.push(
        <hr key={`hr-${i}`} className="my-6 border-slate-700/80" />
      );
      i++;
      continue;
    }

    // Headings
    if (line.startsWith("# ")) {
      elements.push(
        <h1
          key={`h1-${i}`}
          className="mt-2 mb-4 text-2xl md:text-3xl font-bold tracking-tight text-[#F8FAFC] leading-snug"
        >
          {renderInline(line.slice(2))}
        </h1>
      );
      i++;
      continue;
    }
    if (line.startsWith("## ")) {
      elements.push(
        <h2
          key={`h2-${i}`}
          className="mt-7 mb-3 flex items-center gap-2.5 text-xl md:text-2xl font-bold text-[#F8FAFC] border-l-4 border-indigo-400 pl-3.5"
        >
          <span>{renderInline(line.slice(3))}</span>
        </h2>
      );
      i++;
      continue;
    }
    if (line.startsWith("### ")) {
      elements.push(
        <h3
          key={`h3-${i}`}
          className="mt-5 mb-2.5 text-lg md:text-xl font-bold text-slate-100"
        >
          {renderInline(line.slice(4))}
        </h3>
      );
      i++;
      continue;
    }

    // Markdown Table
    if (
      line.trim().startsWith("|") &&
      i + 1 < lines.length &&
      /^\s*\|[\s\-:|]+\|\s*$/.test(lines[i + 1])
    ) {
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());

      const headers = parseRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseRow(lines[i]));
        i++;
      }

      elements.push(
        <div
          key={`tbl-${i}`}
          className="my-5 overflow-x-auto rounded-2xl border border-slate-700 bg-[#090B10]"
        >
          <table className="w-full border-collapse text-left text-sm md:text-base">
            <thead>
              <tr className="border-b border-slate-700 bg-slate-900 text-[#F8FAFC]">
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-4 py-3.5 font-bold whitespace-nowrap"
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {rows.map((r, rIdx) => (
                <tr
                  key={rIdx}
                  className="hover:bg-slate-900/60 transition-colors"
                >
                  {r.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-4 py-3.5 align-top text-slate-200 leading-relaxed"
                    >
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Blockquote
    if (line.trim().startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      elements.push(
        <blockquote
          key={`bq-${i}`}
          className="my-4 rounded-r-xl border-l-4 border-indigo-400 bg-indigo-500/10 px-5 py-4 text-base md:text-lg text-slate-200 space-y-1.5 leading-relaxed"
        >
          {quoteLines.map((ql, qIdx) => (
            <div key={qIdx}>{renderInline(ql)}</div>
          ))}
        </blockquote>
      );
      continue;
    }

    // List items
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const items: { checked?: boolean; text: string }[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        const rawItem = lines[i].replace(/^\s*([-*]|\d+\.)\s+/, "");
        if (rawItem.startsWith("[x] ") || rawItem.startsWith("[X] ")) {
          items.push({ checked: true, text: rawItem.slice(4) });
        } else if (rawItem.startsWith("[ ] ")) {
          items.push({ checked: false, text: rawItem.slice(4) });
        } else {
          items.push({ text: rawItem });
        }
        i++;
      }
      elements.push(
        <ul
          key={`ul-${i}`}
          className="my-3.5 space-y-2.5 text-base md:text-lg text-slate-200"
        >
          {items.map((it, idx) => (
            <li key={idx} className="flex items-start gap-3 leading-relaxed">
              {it.checked !== undefined ? (
                <span
                  className={`mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-sm font-bold ${
                    it.checked
                      ? "border-emerald-400 bg-emerald-500/25 text-emerald-200"
                      : "border-slate-600 bg-slate-900 text-transparent"
                  }`}
                >
                  ✓
                </span>
              ) : (
                <span className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-indigo-400" />
              )}
              <span>{renderInline(it.text)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    elements.push(
      <p
        key={`p-${i}`}
        className="my-3 text-base md:text-lg leading-relaxed text-slate-200"
      >
        {renderInline(line)}
      </p>
    );
    i++;
  }

  return <div className="space-y-1.5">{elements}</div>;
}
