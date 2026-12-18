import {VoiceChannel} from '../shared/voice.mjs';
export class VoiceRoom extends VoiceChannel {
  constructor(session,audio,update) {
    super(session,audio,update,{
      room:speaks=>speaks&&session.game?.phase!=='finished'&&session.game?.game,
      fields:call=>({p_game:call.room}),
      rpc:'table_voice'
    });
  }
}
