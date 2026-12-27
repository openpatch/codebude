import { useState, type FormEvent } from "react";
import type { schoolWords } from "../school-words.js";
import { root } from "../routes";

type Kind = "login" | "teacher" | "join" | "fresh" | "setup";
type Props = {
  T: typeof schoolWords.en;
  kind: Kind;
  school: string;
  needsOldPassword: boolean;
  submit: (values: Record<string, string | boolean>) => Promise<string | void>;
  change: (kind: Kind) => void;
  guest: () => void;
  logout: () => void;
};

export function Login({ T, kind, school, needsOldPassword, submit, change, guest, logout }: Props) {
  const [problem, setProblem] = useState("");
  const [sending, setSending] = useState(false);
  const [title, text, ok] = {
    login: [school || T.login, T.codeText, T.login],
    teacher: [school || T.teacherLogin, "", T.login],
    join: [T.joinTitle, T.joinText, T.joinTitle],
    setup: [T.setupTitle, T.setupText, T.createAccount],
    fresh: [T.freshTitle, T.freshText, T.save],
  }[kind];
  const choosePassword = kind === "fresh" || kind === "setup";
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (choosePassword && data.get("repeat") !== data.get("password")) return setProblem(T.differ);
    const values: Record<string, string | boolean> = {};
    data.forEach((value, key) => { values[key] = String(value); });
    if (!choosePassword) values.stay = data.has("stay");
    setSending(true);
    setProblem("");
    const error = await submit(values);
    if (error) {
      setProblem(error);
      setSending(false);
    }
  }
  return <form className="login" onSubmit={send}>
    <img src={new URL("logo.svg", root).href} alt="" />
    <h1>{title}</h1><p>{text}</p>
    {kind === "login" && <label><span>{T.loginCode}</span><input name="code" autoComplete="off" autoCapitalize="none" spellCheck={false} className="login-code" required /></label>}
    {kind === "join" && <label><span>{T.code}</span><input name="code" autoComplete="off" required /></label>}
    {kind === "setup" && <>
      <label><span>{T.setupCode}</span><input name="code" autoComplete="off" required /></label>
      <label><span>{T.school}</span><input name="school" maxLength={80} /></label>
    </>}
    {(kind === "teacher" || kind === "setup") &&
      <label><span>{T.name}</span><input name="name" autoComplete="username" maxLength={60} required /></label>}
    {kind === "teacher" && <label><span>{T.password}</span><input name="password" type="password" autoComplete="current-password" required /></label>}
    {needsOldPassword && <label><span>{T.oldPassword}</span><input name="old" type="password" autoComplete="current-password" required /></label>}
    {choosePassword ? <>
      <label><span>{T.newPassword}</span><input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
      <label><span>{T.repeat}</span><input name="repeat" type="password" autoComplete="new-password" required /></label>
    </> : <label className="tick"><input name="stay" type="checkbox" />{T.stay}</label>}
    <p className="problem" role="alert">{problem}</p>
    <button className="main" disabled={sending}>{ok}</button>
    {kind === "login" && <>
      <button type="button" className="link" onClick={() => change("join")}>{T.joinNew}</button>
      <button type="button" className="link" onClick={() => change("teacher")}>{T.teacherLogin}</button>
      <button type="button" className="link" onClick={guest}>{T.noAccount}</button>
    </>}
    {(kind === "teacher" || kind === "join") && <button type="button" className="link" onClick={() => change("login")}>{T.back}</button>}
    {kind === "fresh" && <button type="button" className="link" onClick={logout}>{T.logout}</button>}
  </form>;
}
