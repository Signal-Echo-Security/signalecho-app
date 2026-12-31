import { useEffect, useRef, useState } from "react";
import { parseCommunitySubmission, parsePublishedAlerts, scamKinds } from "@signalecho/contracts";
import type { Locale, PublishedAlert, ScamKind } from "@signalecho/contracts";
import type { PrototypeMessages } from "./prototype-catalogs";
import type { ReportMessages } from "./report-catalogs";

const sampleId = "example-delivery-alert";
export const communityLive = import.meta.env.VITE_SIGNAL_ECHO_COMMUNITY_LIVE === "true";

function alertLink(locale: Locale, id: string): string {
  const url = new URL(window.location.pathname, window.location.origin);
  url.searchParams.set("lang", locale);
  url.hash = id;
  return url.toString();
}

export function Community({ messages: t, prototype, names, locale }: {
  messages: ReportMessages;
  prototype: PrototypeMessages;
  names: Record<ScamKind, string>;
  locale: Locale;
}) {
  const [kind, setKind] = useState<ScamKind>("bank");
  const [summary, setSummary] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "received" | "failed">("idle");
  const [alerts, setAlerts] = useState<PublishedAlert[] | null>(null);
  const [alertsFailed, setAlertsFailed] = useState(false);
  const submissionId = useRef<string | null>(null);

  useEffect(() => {
    if (!communityLive) return;
    const request = new AbortController();
    void fetch("/v1/community/alerts", {
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
      cache: "no-store",
      credentials: "omit",
      headers: { "accept-language": locale },
    }).then(async (response) => {
      if (!response.ok) throw new Error("Community alerts unavailable.");
      const reviewed = parsePublishedAlerts(await response.json());
      if (!request.signal.aborted) {
        setAlerts(reviewed);
        setAlertsFailed(false);
      }
    }).catch(() => {
      if (!request.signal.aborted) setAlertsFailed(true);
    });
    return () => request.abort();
  }, [locale]);

  useEffect(() => {
    const hash = window.location.hash;
    if (alerts && hash.startsWith("#alert-")) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
    }
  }, [alerts]);

  function resetSubmission(): void {
    submissionId.current = null;
    setStatus("idle");
  }

  async function submit(): Promise<void> {
    if (status === "sending") return;
    try {
      const id = submissionId.current ??= crypto.randomUUID();
      const submission = parseCommunitySubmission({ id, kind, summary });
      if (communityLive) {
        setStatus("sending");
        const response = await fetch("/v1/community/submissions", {
          method: "POST",
          credentials: "omit",
          signal: AbortSignal.timeout(8000),
          headers: { "content-type": "application/json", "accept-language": locale },
          body: JSON.stringify(submission),
        });
        if (response.status !== 202) throw new Error("Community submission unavailable.");
      }
      setSummary("");
      submissionId.current = null;
      setStatus("received");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <div className="screen">
      <section className="panel" aria-labelledby="community-submit">
        <h2 id="community-submit" tabIndex={-1}>{t.community}</h2>
        <form aria-busy={status === "sending"} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          <label>
            {t.community}
            <select value={kind} disabled={status === "sending"} onChange={(event) => {
              const choice = scamKinds.find((item) => item === event.target.value);
              if (choice) {
                setKind(choice);
                resetSubmission();
              }
            }}>
              {scamKinds.map((item) => <option key={item} value={item}>{names[item]}</option>)}
            </select>
          </label>
          <label>
            {t.publicHint}
            <textarea value={summary} onChange={(event) => {
              setSummary(event.target.value);
              resetSubmission();
            }} disabled={status === "sending"} required minLength={20} maxLength={500} rows={4} dir="auto" />
          </label>
          <button type="submit" disabled={status === "sending"}>{t.send}</button>
        </form>
        <p role="status">{status === "received" ? (communityLive ? t.queued : prototype.simulated) : status === "failed" ? t.failure : ""}</p>
      </section>
      <section className="panel" aria-labelledby="community-alerts" aria-busy={communityLive && alerts === null && !alertsFailed}>
        <h2 id="community-alerts" tabIndex={-1}>{t.alerts}</h2>
        {communityLive ? (
          <>
            <p role="status">{alertsFailed ? t.failure : alerts?.length === 0 ? t.empty : ""}</p>
            {alerts?.map((alert) => {
              const id = `alert-${alert.id}`;
              return (
                <article className="community-alert" id={id} key={alert.id}>
                  <h3>{names[alert.kind]}</h3>
                  <p dir="auto">{alert.summary}</p>
                  <a href={`https://wa.me/?text=${encodeURIComponent(alertLink(locale, id))}`} target="_blank" rel="noopener noreferrer">
                    {t.share}
                  </a>
                </article>
              );
            })}
          </>
        ) : <article className="community-alert" id={sampleId}>
          <h3>{prototype.sample}</h3>
          <p><strong>{names.delivery}</strong></p>
          <p>{prototype.advice}</p>
          <details>
            <summary>{t.share}</summary>
            <p dir="ltr"><code>{alertLink(locale, sampleId)}</code></p>
          </details>
        </article>}
      </section>
    </div>
  );
}
