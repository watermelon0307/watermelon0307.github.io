import { randomUUID } from 'node:crypto';
import { fixture } from '../social-test/database.mjs';
export function starsFixture(options) {
  const db = fixture(options),
    cohort = randomUUID();
  const invoke =
    (name) =>
    (user, p_action, args = {}) =>
      db.rpc(user.uid, name, { p_action, ...args });
  const enroll = (user, group = cohort, voice = true, band = '18+') =>
    db.run(
      "insert into warmth_echo.members(person,cohort,band,voice,expires) values('" +
        user.id +
        "','" +
        group +
        "','" +
        band +
        "'," +
        voice +
        ",now()+interval '2 hours') on conflict(person) do update set cohort=excluded.cohort,band=excluded.band,voice=excluded.voice,expires=excluded.expires;",
    );
  return {
    ...db,
    enroll,
    cohort,
    stars: invoke('stars'),
    planet: invoke('planet'),
    match: invoke('echo'),
    stage: invoke('stage'),
    invoke,
  };
}
