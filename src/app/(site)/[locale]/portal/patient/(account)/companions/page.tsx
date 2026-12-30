import Link from "next/link";
import { AppShell, href } from "@/components/patient-app/AppShell";
import { AppIcon } from "@/components/patient-app/AppIcon";
import { ChatRefresh } from "@/components/patient-app/ChatRefresh";
import { fmtDay } from "@/components/patient-app/view";
import { initials, loadApp, type AppData, type AppProps } from "@/lib/patient-app";
import { conversation, myProfile, profilesById, publicProfiles, requestsOf, unreadFrom } from "@/lib/community";
import { closeness, isListed, mayContact, relationBetween, sortForMe, type CommunityProfile, type Relation } from "@/lib/community-rules";
import { COMMUNITY as C } from "@/lib/community-copy";
import { t } from "@/lib/localize";
import type { Locale } from "@/lib/i18n";
import {
  chatAction,
  connectAction,
  decideAction,
  removeConnectionAction,
  saveProfileAction,
  withdrawAction,
} from "../../community-actions";

export const dynamic = "force-dynamic";

const TABS = ["people", "requests", "connections", "profile"] as const;
type Tab = (typeof TABS)[number];
const ID = /^pr_[a-f0-9]{18}$/;

/**
 * Connections: patients and family members from the same city and country.
 * Joining is a choice: until then nobody sees them, and they are asked first.
 * Others see a name, city and country, never a number or photo. A request is
 * accepted or rejected; a rejection pauses the sender for seven days (the
 * notice is shown before rejecting). Connected people can chat.
 */
export default async function ConnectionsPage(props: AppProps) {
  const app = await loadApp(props);
  const { locale } = app;
  const raw = (await props.searchParams) as Record<string, string | undefined>;
  const me = await myProfile(app.portal);
  const requests = await requestsOf(me._id);
  const chatWith = raw.chat && ID.test(raw.chat) ? raw.chat : null;
  const tab: Tab = chatWith ? "connections" : (TABS as readonly string[]).includes(raw.tab ?? "") ? (raw.tab as Tab) : "people";

  // Everyone this page may name: the people list, and anyone in a request with me.
  const involved = requests.flatMap((item) => [item.from, item.to]).filter((id) => id !== me._id);
  const [people, known, unread] = await Promise.all([tab === "people" && isListed(me) ? publicProfiles(me._id) : Promise.resolve([]), profilesById(involved), unreadFrom(me._id)]);
  const relationOf = (id: string) => relationBetween(me._id, id, requests);
  const incoming = requests.filter((item) => item.to === me._id && item.status === "pending");
  const outgoing = requests.filter((item) => item.from === me._id && item.status === "pending");
  const connected = [...new Set(involved)].filter((id) => relationOf(id).state === "connected").map((id) => known.get(id)).filter((item): item is CommunityProfile => Boolean(item));
  const unreadTotal = [...unread.values()].reduce((sum, count) => sum + count, 0);

  const tabs = {
    path: "companions",
    current: tab,
    items: TABS.map((key) => ({
      key,
      label:
        key === "requests" && incoming.length
          ? { en: `${C.tabs.requests.en} · ${incoming.length}`, ru: `${C.tabs.requests.ru} · ${incoming.length}`, uz: `${C.tabs.requests.uz} · ${incoming.length}` }
          : key === "connections" && unreadTotal
            ? { en: `${C.tabs.connections.en} · ${unreadTotal}`, ru: `${C.tabs.connections.ru} · ${unreadTotal}`, uz: `${C.tabs.connections.uz} · ${unreadTotal}` }
            : C.tabs[key],
    })),
  };

  const ok = raw.ok && raw.ok in C.done ? C.done[raw.ok as keyof typeof C.done] : null;
  const err = raw.err && raw.err in C.errors ? C.errors[raw.err as keyof typeof C.errors] : null;

  let body: React.ReactNode;
  if (chatWith) {
    body = await chatView(app, me, chatWith, known.get(chatWith) ?? null, relationOf(chatWith));
  } else if (tab === "people" && !isListed(me)) {
    body = <ProfileForm app={app} me={me} joining />;
  } else if (tab === "people") {
    const q = (raw.q ?? "").trim().toLowerCase().slice(0, 60);
    const shown = sortForMe(me, people).filter((person) => !q || person.name.toLowerCase().includes(q) || (person.city ?? "").toLowerCase().includes(q));
    body = (
      <>
        <form method="get" action={href(app, "companions")} className="a-row a-sec" style={{ gap: 8 }}>
          <input type="hidden" name="tab" value="people" />
          <input className="a-input" name="q" defaultValue={raw.q ?? ""} placeholder={t(C.search, locale)} aria-label={t(C.search, locale)} style={{ flex: 1 }} />
          <button className="a-btn a-btn-s">{t(C.searchButton, locale)}</button>
        </form>
        <ul className="a-card a-list a-sec">
          {shown.length === 0 ? (
            <li className="a-li">
              <span className="a-t">
                <small>{t(C.nobody, locale)}</small>
              </span>
            </li>
          ) : null}
          {shown.map((person) => (
            <PersonRow key={person._id} app={app} me={me} person={person} relation={relationOf(person._id)} unread={unread.get(person._id) ?? 0} />
          ))}
        </ul>
      </>
    );
  } else if (tab === "requests") {
    body = (
      <>
        <p className="a-sec a-tiny a-muted" style={{ fontWeight: 700 }}>
          {t(C.incoming, locale)}
        </p>
        <ul className="a-card a-list">
          {incoming.length === 0 ? (
            <li className="a-li">
              <span className="a-t">
                <small>{t(C.noRequests, locale)}</small>
              </span>
            </li>
          ) : null}
          {incoming.map((item) => {
            const person = known.get(item.from);
            if (!person) return null;
            const confirming = raw.confirm === person._id;
            return (
              <li key={item._id} className="a-li" style={{ flexWrap: "wrap" }}>
                <Avatar person={person} />
                <span className="a-t">
                  <b>{person.name}</b>
                  <small>{placeOf(person)}</small>
                </span>
                {confirming ? null : (
                  <span className="a-row" style={{ gap: 6 }}>
                    <form action={decideAction}>
                      <Fields locale={locale} other={person._id} />
                      <button name="decision" value="accept" className="a-btn a-btn-p" style={{ minHeight: 36, padding: "0 12px" }}>
                        {t(C.accept, locale)}
                      </button>
                    </form>
                    <Link href={href(app, "companions", `tab=requests&confirm=${person._id}`)} className="a-btn a-btn-s" style={{ minHeight: 36, padding: "0 12px" }}>
                      {t(C.reject, locale)}
                    </Link>
                  </span>
                )}
                {confirming ? <RejectConfirm app={app} other={person._id} /> : null}
              </li>
            );
          })}
        </ul>
        {outgoing.length ? (
          <>
            <p className="a-sec a-tiny a-muted" style={{ fontWeight: 700 }}>
              {t(C.outgoing, locale)}
            </p>
            <ul className="a-card a-list">
              {outgoing.map((item) => {
                const person = known.get(item.to);
                if (!person) return null;
                return (
                  <li key={item._id} className="a-li">
                    <Avatar person={person} />
                    <span className="a-t">
                      <b>{person.name}</b>
                      <small>{t(C.sent, locale)}</small>
                    </span>
                    <form action={withdrawAction}>
                      <Fields locale={locale} other={person._id} />
                      <button className="a-btn a-btn-s" style={{ minHeight: 36, padding: "0 12px" }}>
                        {t(C.withdraw, locale)}
                      </button>
                    </form>
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
      </>
    );
  } else if (tab === "connections") {
    body = (
      <ul className="a-card a-list a-sec">
        {connected.length === 0 ? (
          <li className="a-li">
            <span className="a-t">
              <small>{t(C.noConnections, locale)}</small>
            </span>
          </li>
        ) : null}
        {sortForMe(me, connected).map((person) => (
          <li key={person._id} className="a-li" style={{ flexWrap: "wrap" }}>
            <Avatar person={person} />
            <span className="a-t">
              <b>{person.name}</b>
              <small>{placeOf(person)}</small>
            </span>
            <span className="a-row" style={{ gap: 6 }}>
              <Link href={href(app, "companions", `chat=${person._id}`)} className="a-btn a-btn-p" style={{ minHeight: 36, padding: "0 12px" }}>
                <AppIcon name="chat" />
                {t(C.chat, locale)}
                {unread.get(person._id) ? ` · ${unread.get(person._id)}` : ""}
              </Link>
              <details>
                <summary className="a-btn a-btn-s" style={{ minHeight: 36, padding: "0 12px", listStyle: "none", cursor: "pointer" }}>
                  {t(C.remove, locale)}
                </summary>
                <form action={removeConnectionAction} className="a-hint a-alert" style={{ flexDirection: "column" }}>
                  <Fields locale={locale} other={person._id} />
                  <span>{t(C.removeConfirm, locale)}</span>
                  <button className="a-btn a-btn-s" style={{ minHeight: 34 }}>
                    {t(C.remove, locale)}
                  </button>
                </form>
              </details>
            </span>
          </li>
        ))}
      </ul>
    );
  } else {
    body = <ProfileForm app={app} me={me} />;
  }

  return (
    <AppShell app={app} section="companions" title={t(C.title, locale)} tabs={tabs}>
      <p className="a-tiny a-muted">{t(C.lead, locale)}</p>
      {tab !== "people" && !isListed(me) ? (
        <p className="a-hint">
          <AppIcon name="lock" />
          <span>{t(C.notListed, locale)}</span>
        </p>
      ) : null}
      {ok ? (
        <p className="a-hint" role="status">
          <AppIcon name="check" />
          <span>{t(ok, locale)}</span>
        </p>
      ) : null}
      {err ? (
        <p className="a-hint a-alert" role="alert">
          <AppIcon name="alert" />
          <span>{t(err, locale)}</span>
        </p>
      ) : null}
      {body}
      <p className="a-hint">
        <AppIcon name="shield" />
        <span>{t(C.safety, locale)}</span>
      </p>
    </AppShell>
  );
}

const placeOf = (person: Pick<CommunityProfile, "city" | "country">) => [person.city, person.country].filter(Boolean).join(", ");

function Fields({ locale, other }: { locale: Locale; other: string }) {
  return (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="other" value={other} />
    </>
  );
}

function Avatar({ person, size = 40 }: { person: Pick<CommunityProfile, "name">; size?: number }) {
  return (
    <span className="a-av" style={{ width: size, height: size, borderRadius: 12, fontSize: 13 }}>
      {initials(person.name)}
    </span>
  );
}

function PersonRow({ app, me, person, relation, unread }: { app: AppData; me: CommunityProfile; person: CommunityProfile; relation: Relation; unread: number }) {
  const { locale } = app;
  const near = closeness(me, person);
  let action: React.ReactNode = null;
  if (relation.state === "none") {
    action = (
      <form action={connectAction}>
        <Fields locale={locale} other={person._id} />
        <button className="a-btn a-btn-p" style={{ minHeight: 36, padding: "0 12px" }}>
          <AppIcon name="plus" />
          {t(C.connect, locale)}
        </button>
      </form>
    );
  } else if (relation.state === "sent") {
    action = <span className="a-pill t-ok">{t(C.sent, locale)}</span>;
  } else if (relation.state === "received") {
    action = (
      <Link href={href(app, "companions", "tab=requests")} className="a-btn a-btn-p" style={{ minHeight: 36, padding: "0 12px" }}>
        {t(C.accept, locale)}
      </Link>
    );
  } else if (relation.state === "connected") {
    action = (
      <Link href={href(app, "companions", `chat=${person._id}`)} className="a-btn a-btn-t" style={{ minHeight: 36, padding: "0 12px" }}>
        <AppIcon name="chat" />
        {t(C.chat, locale)}
        {unread ? ` · ${unread}` : ""}
      </Link>
    );
  } else if (relation.state === "blocked") {
    action = <small className="a-muted">{t(C.blockedUntil(fmtDay(relation.until.slice(0, 10), locale)), locale)}</small>;
  }
  return (
    <li className="a-li">
      <Avatar person={person} />
      <span className="a-t">
        <b>{person.name}</b>
        <small>{placeOf(person)}</small>
        <small style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {near ? <span className="a-pill t-ok">{t(near === "city" ? C.sameCity : C.sameCountry, locale)}</span> : null}
          {person.kind === "family" ? <span className="a-pill">{t(C.family, locale)}</span> : null}
        </small>
      </span>
      {action}
    </li>
  );
}

function RejectConfirm({ app, other }: { app: AppData; other: string }) {
  const { locale } = app;
  return (
    <form action={decideAction} className="a-hint a-alert" role="alertdialog" aria-labelledby="reject-title" style={{ flexDirection: "column", width: "100%" }}>
      <Fields locale={locale} other={other} />
      <b id="reject-title">{t(C.rejectTitle, locale)}</b>
      <span>{t(C.rejectNotice, locale)}</span>
      <span className="a-row" style={{ gap: 8 }}>
        <button name="decision" value="reject" className="a-btn a-btn-p" style={{ minHeight: 36, padding: "0 12px" }}>
          {t(C.rejectConfirm, locale)}
        </button>
        <Link href={href(app, "companions", "tab=requests")} className="a-btn a-btn-s" style={{ minHeight: 36, padding: "0 12px" }}>
          {t(C.cancel, locale)}
        </Link>
      </span>
    </form>
  );
}

async function chatView(app: AppData, me: CommunityProfile, otherId: string, other: CommunityProfile | null, relation: Relation): Promise<React.ReactNode> {
  const { locale } = app;
  const backLink = (
    <Link href={href(app, "companions", "tab=connections")} className="a-link" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
      <AppIcon name="left" />
      {t(C.back, locale)}
    </Link>
  );
  if (!other || !mayContact(relation)) {
    return (
      <div className="a-sec">
        {backLink}
        <p className="a-hint">
          <AppIcon name="lock" />
          <span>{t(C.notConnected, locale)}</span>
        </p>
      </div>
    );
  }
  const messages = await conversation(me._id, otherId);
  return (
    <div className="a-sec">
      <ChatRefresh />
      {backLink}
      <div className="a-card a-pad a-sec">
        <div className="a-row" style={{ gap: 10, marginBottom: 10 }}>
          <Avatar person={other} size={36} />
          <span className="a-t">
            <b>{other.name}</b>
            <small className="a-muted">{placeOf(other)}</small>
          </span>
        </div>
        <div className="a-bubbles">
          {messages.length === 0 ? <p className="a-tiny a-muted">{t(C.chatEmpty, locale)}</p> : null}
          {messages.map((message) => (
            <div key={message._id} className={`a-bub ${message.from === me._id ? "me" : "them"}`}>
              {message.text}
              <small>{fmtTime(message.at, locale)}</small>
            </div>
          ))}
        </div>
        <form action={chatAction} className="a-row" style={{ gap: 8, marginTop: 12 }}>
          <Fields locale={locale} other={otherId} />
          <input className="a-input" name="text" required maxLength={1000} autoComplete="off" placeholder={t(C.messagePlaceholder, locale)} aria-label={t(C.messagePlaceholder, locale)} style={{ flex: 1 }} />
          <button className="a-btn a-btn-p">{t(C.send, locale)}</button>
        </form>
      </div>
    </div>
  );
}

const fmtTime = (iso: string, locale: Locale) =>
  new Date(iso).toLocaleString(locale === "oz" ? "uz" : locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** What others will see, and the choice to be listed. `joining`: the first time, before they have agreed. */
function ProfileForm({ app, me, joining = false }: { app: AppData; me: CommunityProfile; joining?: boolean }) {
  const { locale } = app;
  return (
    <>
      <p className="a-hint">
        <AppIcon name="users" />
        <span>{t(joining ? C.joinLead : C.profileLead, locale)}</span>
      </p>
      <form action={saveProfileAction} className="a-card a-pad a-sec">
        <input type="hidden" name="locale" value={locale} />
        {joining ? <input type="hidden" name="from" value="join" /> : null}
        <label className="a-field" style={{ marginTop: 0 }}>
          <span>{t(C.name, locale)}</span>
          <input className="a-input" name="name" defaultValue={me.name} required maxLength={80} />
        </label>
        <div className="a-row" style={{ gap: 10 }}>
          <label className="a-field" style={{ flex: 1 }}>
            <span>{t(C.city, locale)}</span>
            <input className="a-input" name="city" defaultValue={me.city ?? ""} maxLength={80} />
          </label>
          <label className="a-field" style={{ flex: 1 }}>
            <span>{t(C.country, locale)}</span>
            <input className="a-input" name="country" defaultValue={me.country ?? ""} maxLength={80} />
          </label>
        </div>
        <label className="a-tog-label" style={{ marginTop: 14 }}>
          <span style={{ flex: 1 }}>
            <b style={{ fontSize: 14, display: "block" }}>{t(C.listed, locale)}</b>
            <span className="a-tiny a-muted">{t(C.listedHint, locale)}</span>
          </span>
          <input type="checkbox" name="listed" required={joining} defaultChecked={isListed(me)} style={{ width: 22, height: 22, accentColor: "var(--primary)" }} />
        </label>
        <button className="a-btn a-btn-p a-w" style={{ marginTop: 14 }}>
          {t(joining ? C.join : C.save, locale)}
        </button>
      </form>
    </>
  );
}
