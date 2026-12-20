import fs from "node:fs";
import { randomUUID, createHash, createPublicKey } from "node:crypto";

const hash = (value) => createHash("sha256").update(value).digest("hex");
const id = (s) => typeof s === "string" && /^[a-f0-9]{64}$/.test(s);
const packet = (s) => typeof s === "string" && /^[A-Za-z0-9+/=]{40,}$/.test(s);
function validMember(m) {
  if (!id(m?.id) || !packet(m.publicKey) || m.publicKey.length > 800)
    return false;
  const key = createPublicKey({
    key: Buffer.from(m.publicKey, "base64"),
    format: "der",
    type: "spki",
  });
  return (
    key.asymmetricKeyType === "rsa" &&
    key.asymmetricKeyDetails.modulusLength === 3072
  );
}
const wrapped = (s) => packet(s) && s.length === 512;
export function relay(dir, now = Date.now, limit = Infinity) {
  const pending = new Map();
  return function handle(input) {
    const { action, group, token, member, invitation, rev, body, envelope } =
      input;
    const bad = { status: 400 },
      denied = { status: 403 },
      stale = { status: 409 };
    if (!id(group) || !id(token)) return bad;
    const actor = hash(token);
    const path = dir + "/managed-" + group;
    const data = fs.existsSync(path) ? JSON.parse(fs.readFileSync(path)) : null;
    function commit(value) {
      value.rev = randomUUID();
      const tmp = path + "." + randomUUID();
      fs.writeFileSync(tmp, JSON.stringify(value), { mode: 0o600 });
      fs.renameSync(tmp, path);
      return { rev: value.rev };
    }
    if (action === "create") {
      if (data) return stale;
      if (
        Number.isFinite(limit) &&
        fs.readdirSync(dir).filter((name) => name.startsWith("managed-"))
          .length >= limit
      )
        return { status: 413 };
      if (
        !validMember(member) ||
        member.id !== actor ||
        !wrapped(envelope) ||
        !packet(body)
      )
        return bad;
      return commit({
        owner: actor,
        members: [{ id: actor, publicKey: member.publicKey, envelope }],
        body,
      });
    }
    if (!data) return denied;
    const self = data.members.find((m) => m.id === actor);
    for (const [key, value] of pending)
      if (value.until <= now()) pending.delete(key);
    const invite = pending.get(group);
    if (action === "claim") {
      if (
        !invite ||
        !id(invitation) ||
        hash(invitation) !== invite.digest ||
        invite.member ||
        self
      )
        return denied;
      if (!validMember(member) || member.id !== actor) return bad;
      invite.member = { id: actor, publicKey: member.publicKey };
      return { until: invite.until };
    }
    if (action === "wait" && !self && invite?.member?.id === actor)
      return { waiting: true };
    if (!self) return denied;
    const owner = data.owner === actor;
    const patches = data.patches || [];
    if (action === "watch") return { changed: rev !== data.rev };
    if (action === "pull") {
      const remaining =
        1048576 - patches.reduce((sum, p) => sum + p.body.length, 0);
      const info = {
        rev: data.rev,
        budget: patches.length >= 32 ? 0 : remaining,
      };
      if (rev === data.rev) return info;
      const start = patches.findIndex((p) => p.base === rev);
      if (start >= 0) return { ...info, patches: patches.slice(start) };
      return { ...info, body: data.body, envelope: self.envelope, patches };
    }
    if (action === "patch") {
      if (rev !== data.rev) return stale;
      if (
        !packet(body) ||
        patches.length >= 32 ||
        patches.reduce((sum, p) => sum + p.body.length, body.length) > 1048576
      )
        return bad;
      return commit({ ...data, patches: [...patches, { base: rev, body }] });
    }
    // Older clients cannot safely merge an incomplete checkpoint.
    if (action === "read" && patches.length) return stale;
    if (action === "wait") return { waiting: false };
    if (action === "read")
      return { rev: data.rev, body: data.body, envelope: self.envelope };
    if (action === "write") {
      if (rev !== data.rev) return stale;
      if (!packet(body)) return bad;
      return commit({ ...data, body, patches: [] });
    }
    if (action === "list")
      return {
        owner: data.owner,
        rev: data.rev,
        members: data.members.map(({ id, publicKey }) => ({ id, publicKey })),
        pending: owner ? invite : undefined,
      };
    if (!owner) return denied;
    if (action === "rotate") {
      if (rev !== data.rev) return stale;
      const { target, envelopes } = input;
      if (
        target !== null &&
        (!id(target) ||
          target === actor ||
          !data.members.some((m) => m.id === target))
      )
        return bad;
      const retained = data.members.filter((m) => m.id !== target);
      if (
        !packet(body) ||
        !envelopes ||
        Object.keys(envelopes).length !== retained.length ||
        !retained.every((m) => wrapped(envelopes[m.id]))
      )
        return bad;
      const members = retained.map((m) => ({
        ...m,
        envelope: envelopes[m.id],
      }));
      const result = commit({ ...data, members, body, patches: [] });
      pending.delete(group);
      return result;
    }
    if (action === "invite") {
      if (!id(input.digest)) return bad;
      const until = now() + 120000;
      pending.set(group, { digest: input.digest, until });
      return { until };
    }
    if (action === "cancel") {
      pending.delete(group);
      return {};
    }
    if (action === "approve") {
      if (
        !invite?.member ||
        invite.member.id !== input.target ||
        invite.member.publicKey !== input.publicKey ||
        !wrapped(envelope)
      )
        return denied;
      if (rev !== data.rev) return stale;
      const result = commit({
        ...data,
        members: [...data.members, { ...invite.member, envelope }],
      });
      pending.delete(group);
      return result;
    }
    return bad;
  };
}
