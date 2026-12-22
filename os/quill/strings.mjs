// Traditional Chinese is the canonical key. Translations are loaded with quill only.
const rows=`
預覽修改|预览修改|変更を確認|수정 미리 보기|Preview edit
同步草稿|同步草稿|同期下書き|공유 초안|Shared draft
撤回邀請|撤回邀请|招待を取り消す|초대 취소|Cancel invite
同步共剪|同步共剪|同期編集|동시 편집|Live editing
比對共同版|比对共同版|共同版と比べる|공동 버전과 비교|Compare with approved cut
開啟同步草稿|打开同步草稿|同期下書きを開く|공유 초안 열기|Open shared draft
同意同步共剪|同意同步共剪|同期編集に同意|동시 편집 동의|Allow live editing
使用最新內容|使用最新内容|最新版を使う|최신 내용 사용|Use latest version
結束同步共剪|结束同步共剪|同期編集を終了|동시 편집 종료|End live editing
你剛剛同步了|你刚刚同步了|自分が同期|내가 동기화함|You synced
邀請同步共剪|邀请同步共剪|同期編集に招待|동시 편집에 초대|Invite to live editing
將同步草稿送審|将同步草稿送审|下書きの確認を依頼|초안 검토 요청|Propose shared draft
對方剛剛同步了|对方刚刚同步了|相手が同期|상대가 동기화함|Your coauthor synced
確認同步此區段|确认同步此区段|この部分を同期する|이 구간 동기화|Confirm and sync section
重新核對我的修改|重新核对我的修改|自分の変更を再確認|내 수정 다시 확인|Review my edits again
內容和同步草稿相同。|内容和同步草稿相同。|同期下書きと同じ内容です。|공유 초안과 내용이 같아요.|No changes to the shared draft.
對方邀請你同步共剪。|对方邀请你同步共剪。|同期編集に招待されました。|동시 편집 초대를 받았어요.|Your coauthor invited you to edit together.
同步草稿已更新，請核對目前的差異。|同步草稿已更新，请核对当前的差异。|同期下書きが更新されました。現在の差分を確認してください。|공유 초안이 바뀌었어요. 최신 차이를 확인하세요.|The shared draft changed. Review the latest differences.
請先結束同步共剪，才能送出其他提案。|请先结束同步共剪，才能送出其他提案。|別の提案を送る前に同期編集を終了してください。|다른 제안을 보내려면 동시 편집을 먼저 종료하세요.|End live editing before sending another proposal.
我同意在這份合作中同步編輯共同版本的副本。|我同意在这份合作中同步编辑共同版本的副本。|この共同制作で共同版のコピーを同期編集することに同意します。|이번 작업에서 공동 버전의 복사본을 함께 편집하는 데 동의해요.|I agree to edit a copy of this approved cut with my coauthor.
只更新雙方的同步草稿，正式共同版保持原樣。|只更新双方的同步草稿，正式共同版保持原样。|同期下書きだけを更新し、採用済みの共同版は変更しません。|공유 초안만 업데이트해요. 승인된 공동 버전은 유지돼요.|Only the shared draft will change. The approved cut stays as it is.
此區段已變更。你的輸入仍在，請比對後再同步。|此区段已变更。你的输入仍在，请比对后再同步。|この部分は変更されました。入力内容は残っています。比較してから同期してください。|이 구간이 바뀌었어요. 입력한 내용은 남아 있으니 비교한 뒤 동기화하세요.|This section changed. Your input is still here. Compare before syncing.
輸入只留在這個視窗。預覽後確認同步，對方才看得到。|输入只留在这个窗口。预览后确认同步，对方才能看到。|入力内容はこの画面内に残ります。プレビュー後、同期を確定すると相手に表示されます。|입력은 이 창에만 남아요. 미리 보고 동기화를 확인해야 상대에게 보여요.|Your input stays in this window until you preview and confirm the sync.
只帶入你改過的欄位。兩人都改過的欄位會顯示你的版本。|只带入你改过的字段。两人都改过的字段会显示你的版本。|変更した項目だけを反映します。両者が変更した項目にはあなたの値が表示されます。|내가 바꾼 항목만 반영해요. 둘 다 수정한 항목은 내 버전으로 보여요.|Only your edits carry over. If both edited a field, the proposal shows your value.
撤回邀請或刪除雙方的同步草稿，保留已採用的共同版本。|撤回邀请或删除双方的同步草稿，保留已采用的共同版本。|招待を取り消すか、両者の同期下書きを削除します。採用した共同版は残ります。|초대를 취소하거나 두 사람의 공유 초안을 삭제해요. 승인된 버전은 유지돼요.|Cancel the invite or delete the draft for both editors. Keep the approved cut.
兩人各自同意後才會開始。只有按下同步的區段會交給對方。|两人各自同意后才会开始。只有按下同步的区段会交给对方。|双方が同意すると開始します。同期した部分だけが相手に送られます。|두 사람 모두 동의해야 시작해요. 동기화를 누른 구간만 상대에게 전해져요.|Both editors must agree. The other editor sees only the sections you choose to sync.
可改字幕、剪點、配樂與音軌。新增或重排素材請另開提案。|可改字幕、剪点、配乐与音轨。新增或重排素材请另开提案。|字幕、カット、音楽と音声を調整できます。素材の追加や並べ替えは別の提案で行います。|자막과 편집점, 배경 음악, 트랙을 조정하세요. 소재 추가나 순서 변경은 별도 제안으로 보내세요.|Edit captions, trims, music and tracks. Use another proposal to add or reorder clips.
結束同步並將這份草稿交給對方審閱。採用後才會更新共同版。|结束同步并将这份草稿交给对方审阅。采用后才会更新共同版。|同期を終了し、下書きを相手に送ります。相手が採用すると共同版が更新されます。|동기화를 마치고 초안 검토를 요청해요. 상대가 승인해야 공동 버전이 바뀌어요.|End live editing and send this draft to your coauthor. It becomes the new cut only after approval.
同一份草稿留到授權到期。任一人可提前結束，已採用的版本不變。|同一份草稿保留到授权到期。任一人可提前结束，已采用的版本不变。|下書きは許可の期限まで残ります。どちらも途中で終了でき、共同版は変わりません。|초안은 권한이 만료될 때까지 남아요. 누구나 먼저 끝낼 수 있으며 승인본은 유지돼요.|The draft lasts until permission expires. Either editor can end it early without changing the approved cut.
多軌共剪|多轨共剪|マルチトラック共同編集|멀티트랙 공동 편집|Shared audio tracks
開啟多軌共剪|开启多轨共剪|マルチトラック共同編集を許可|멀티트랙 공동 편집 허용|Allow shared tracks
多軌共剪已開啟|多轨共剪已开启|マルチトラック共同編集中|멀티트랙 공동 편집 사용 중|Shared tracks enabled
對方已同意多軌共剪。|对方已同意多轨共剪。|相手はマルチトラック共同編集を許可しました。|상대가 멀티트랙 공동 편집을 허용했어요.|Your coauthor has allowed shared tracks.
請先處理待審提案，再開啟多軌共剪。|请先处理待审提案，再开启多轨共剪。|先に審査中の提案を処理してください。|대기 중인 제안을 먼저 처리하세요.|Resolve the pending proposal before enabling shared tracks.
雙方另行同意後，可在本次合作交換音軌剪點、音量與素材指紋。原檔留在本機，授權時間不變。|双方另行同意后，可在本次合作交换音轨剪点、音量与素材指纹。原文件留在本机，授权时间不变。|双方の追加同意で、この共同編集で音声の編集点、音量、素材の指紋を共有できます。原本は端末に残り、期限は変わりません。|두 사람이 따로 동의하면 이번 협업에서 오디오 편집점, 음량, 소재 지문을 공유할 수 있어요. 원본은 기기에 남고 만료 시간은 그대로예요.|If both agree separately, proposals here can include audio edits, volume and file fingerprints. Originals stay on your device. The expiry stays the same.
舊版無法開啟含多軌的共同清單或提案。請先更新兩人的裝置。|旧版无法打开含多轨的共同清单或提案。请先更新两人的设备。|旧版ではマルチトラックの共有リストや提案を開けません。双方の端末を更新してください。|구버전에서는 멀티트랙 목록이나 제안을 열 수 없어요. 두 사람 모두 기기를 업데이트하세요.|Older versions cannot open multitrack proposals or lists. Update both editors’ devices first.
同意在這份合作啟用多軌。每份提案仍須另外確認。|同意在这份合作启用多轨。每份提案仍须另外确认。|この共同編集でマルチトラックを許可します。各提案には別途確認が必要です。|이 협업에서 멀티트랙을 허용해요. 제안은 각각 따로 확인해야 해요.|I allow multiple tracks for this collaboration. Each proposal still needs separate confirmation.
此專案需雙方先開啟多軌共剪。|此项目需双方先开启多轨共剪。|双方がマルチトラック共同編集を許可する必要があります。|이 프로젝트를 사용하려면 두 사람 모두 멀티트랙 공동 편집을 허용해야 해요.|Both editors must allow shared tracks to use this project.
多軌共剪尚未開放，仍可在個人剪接台編輯。|多轨共剪尚未开放，仍可在个人剪辑台编辑。|マルチトラック共同編集はまだ利用できません。個人編集は可能です。|멀티트랙 공동 편집은 아직 사용할 수 없어요. 개인 편집실에서 계속 편집할 수 있어요.|Shared tracks are unavailable here. You can still edit in the personal editor.
多軌|多轨|マルチトラック|멀티트랙|Tracks
附加音軌|附加音轨|追加の音声トラック|추가 오디오 트랙|Additional tracks
音軌|音轨|トラック|트랙|Track
超出片尾|超出片尾|映像より後|영상 끝 초과|Past the end
超出片尾的聲音會保留在清單，預覽與輸出只播放片長內的部分。|超出片尾的声音会保留在清单，预览与输出只播放片长内的部分。|映像終了後の音声はリストに残ります。試写と書き出しでは映像の長さまで再生します。|영상을 넘어간 소리도 목록에 남아요. 미리 보기와 내보내기는 영상 길이까지만 재생해요.|Audio past the end stays on the list. Previews and exports stop at the end of the picture.
可疊放四軌。同軌不可重疊。移動影片片段時，音軌會留在原本的時間點。|可叠放四轨。同轨不可重叠。移动影片片段时，音轨会留在原本的时间点。|4トラックまで重ねられます。同じトラックでは重ねられません。映像の順番を変えても音の開始位置は変わりません。|네 트랙을 겹칠 수 있어요. 같은 트랙 안에서는 겹칠 수 없어요. 영상을 옮겨도 소리의 시작 시간은 유지돼요.|Mix up to four tracks. Sounds in the same track cannot overlap. Moving the picture leaves sounds at their original times.
加入音檔|加入音频文件|音声を追加|오디오 파일 추가|Add audio file
重用音檔|重用音频文件|音声を再利用|오디오 파일 다시 사용|Reuse audio
從播放點尋找空位。放不下時，會從頭尋找。|从播放点寻找空位。放不下时，会从头寻找。|再生位置から空きを探します。入らない場合は先頭から探し直します。|재생 위치부터 빈 곳을 찾아요. 들어갈 곳이 없으면 처음부터 찾아요.|Placement starts at the playhead. If the sound won’t fit, the search restarts at the beginning.
從所選片段的起點找空位。要加入其他音檔，請先在個人剪接台製作。|从所选片段的起点找空位。要加入其他音频文件，请先在个人剪辑台制作。|選択した映像の頭から空きを探します。別の音声は個人編集で追加してください。|선택한 장면의 시작부터 빈 곳을 찾아요. 다른 소리는 개인 편집실에서 먼저 추가하세요.|Placement starts at the selected shot. To add other files, start in the personal editor.
加入第一段聲音會轉為多軌專案，舊版將看不到它。移除所有附加聲音可恢復原格式。繼續嗎？|加入第一段声音会转为多轨项目，旧版将看不到它。移除所有附加声音可恢复原格式。继续吗？|音声を追加するとマルチトラック形式になり、旧版では表示されません。追加した音声をすべて外すと元の形式に戻ります。続けますか？|첫 소리를 추가하면 구버전에서 볼 수 없는 멀티트랙 프로젝트가 돼요. 추가한 소리를 모두 제거하면 원래 형식으로 돌아가요. 계속할까요?|Adding a sound converts this project to multitrack. Older versions will no longer list it. Remove all additional sounds to restore the original format. Continue?
將起點設為播放點|将起点设为播放点|開始位置を再生位置に合わせる|재생 위치를 시작점으로 설정|Set start to playhead
音檔終點（秒）|音频终点（秒）|音声の終了位置（秒）|오디오 종료 지점(초)|Audio out (s)
淡入（秒）|淡入（秒）|フェードイン（秒）|페이드 인(초)|Fade in (s)
淡出（秒）|淡出（秒）|フェードアウト（秒）|페이드 아웃(초)|Fade out (s)
分割聲音|分割声音|音声を分割|소리 나누기|Split sound
分割點須避開淡入與淡出區間。|分割点须避开淡入与淡出区间。|フェード中は分割できません。|페이드 구간에서는 나눌 수 없어요.|Choose a point outside the fades.
複製聲音|复制声音|音声を複製|소리 복제|Duplicate sound
移除聲音|移除声音|音声を外す|소리 제거|Remove sound
移除這段聲音並清除不再使用的本機副本？|移除这段声音并清除不再使用的本机副本？|この音声を外し、未使用になった端末のコピーを削除しますか？|이 소리를 제거하고 사용하지 않는 기기 사본을 삭제할까요?|Remove this sound and delete the local copy if no longer used?
請核對音軌和數值。時間最小單位為 0.1 秒。|请核对音轨和数值。时间最小单位为 0.1 秒。|トラックと数値を確認してください。時間は0.1秒単位です。|트랙과 숫자를 확인하세요. 시간은 0.1초 단위예요.|Check the track and values. Use 0.1 s increments.
四軌合計最多 24 段聲音。|四轨合计最多 24 段声音。|4トラック合わせて24個までです。|네 트랙에 소리를 총 24개까지 넣을 수 있어요.|Up to 24 sounds across four tracks.
這條音軌已有聲音。請換一軌或調整時間。|这条音轨已有声音。请换一轨或调整时间。|この位置に音声があります。トラックまたは時間を変えてください。|이 트랙에 소리가 겹쳐요. 다른 트랙을 선택하거나 시간을 바꾸세요.|This overlaps another sound. Change track or adjust the timing.
淡入與淡出各最多 10 秒，總和須在片段內。分割點須避開淡化區間。|淡入与淡出各最多 10 秒，总和须在片段内。分割点须避开淡化区间。|フェードは各10秒までで、合計は音声の長さ以内です。フェード中は分割できません。|각 페이드는 10초 이내이며 합계는 소리 길이를 넘을 수 없어요. 페이드 구간은 나눌 수 없어요.|Fades can be up to 10 s each and must fit together inside the sound. Split outside the fades.
五分鐘內沒有可用的空位。請先縮短或移除聲音。|五分钟内没有可用的空位。请先缩短或移除声音。|5分以内に空きがありません。音声を短くするか外してください。|5분 안에 빈 곳이 없어요. 소리를 줄이거나 제거하세요.|No room in five minutes. Shorten or remove a sound first.
本機試播|本机试播|端末で試写|기기에서 미리 보기|Local preview
結束試播|结束试播|試写を閉じる|미리 보기 닫기|Close preview
原檔只用於這次試播，不會傳給對方或另存。切換畫面後請重新選取。|原文件仅用于本次试播，不会发给对方或另存。切换画面后请重新选择。|元ファイルは今回の試写にだけ使います。送信や保存はしません。画面を離れたら再選択してください。|원본은 이 미리 보기에만 사용해요. 전송하거나 따로 저장하지 않아요. 화면을 전환한 뒤 다시 선택하세요.|Originals are used only for this preview. Nothing is sent or saved. Select them again after leaving this screen.
從個人專案比對|从个人项目对比|個人プロジェクトと照合|개인 프로젝트와 비교|Check my local projects
使用相同素材|使用相同素材|一致する素材を使用|일치하는 소재 사용|Use matching media
找不到相同素材，請自行選檔。|没有找到相同素材，请自行选文件。|一致する素材がありません。ファイルを選んでください。|일치하는 소재가 없어요. 파일을 직접 선택하세요.|No matches. Select the originals manually.
一次一份提案。另一人採用後才更新共同版本。要加入影片或音樂，先用個人剪接台製作。|一次一份提案。另一人采纳后才更新共同版本。要加入视频或音乐，先用个人剪辑台制作。|提案は一度に一つ。相手が採用すると共有版が更新されます。映像や音楽は先に個人編集で追加してください。|제안은 한 번에 하나씩, 상대가 수락해야 공동 버전에 적용돼요. 영상이나 음악은 개인 편집실에서 먼저 추가하세요.|One proposal at a time. Your coauthor must accept it to update the shared cut. Add footage and music in the personal editor first.
修改共同版|修改共同版|共有版を編集|공동 버전 수정|Edit shared cut
共同剪接|共同剪辑|共同編集|공동 편집|Shared editing
共同剪接已結束或授權已變動。|共同剪辑已结束或授权已变更。|共同編集が終了したか、権限が変わりました。|공동 편집이 끝났거나 권한이 변경됐어요.|Shared editing ended or access changed.
共同版本|共同版本|共有版|공동 버전|Shared cut
共同版本已更新。請先比對差異，草稿仍然保留。|共同版本已更新。请先对比差异，草稿仍然保留。|共有版が更新されました。下書きを残したまま差分を確認できます。|공동 버전이 바뀌었어요. 초안은 유지되니 먼저 차이를 확인하세요.|The shared cut changed. Your draft is still here. Compare it with the new version first.
分割後兩段的淡化會歸零。|分割后两段的淡化会归零。|分割後は両方のフェードがゼロになります。|분할하면 두 구간 모두 페이드가 0으로 초기화돼요.|Splitting resets the fades on both parts.
分割片段|分割片段|クリップを分割|클립 분할|Split clip
剪接狀態已變動，請重新核對。|剪辑状态已变更，请重新核对。|編集状況が変わりました。もう一度確認してください。|편집 상태가 바뀌었어요. 다시 확인하세요.|Editing status changed. Check again.
另存到個人剪接台|另存到个人剪辑台|個人編集に別名保存|개인 편집실에 복사|Save to personal editor
另存草稿到個人剪接台|另存草稿到个人剪辑台|下書きを個人編集に保存|개인 편집실에 초안 복사|Copy draft to personal editor
只交換片名、字幕、剪點、配樂設定和素材資料。原始檔案與檔名留在各自裝置。|只交换片名、字幕、剪辑点、配乐设置和素材信息。原始文件和文件名留在各自设备。|作品名、字幕、カット、音楽設定と素材情報だけを共有します。元ファイルとファイル名は各自の端末に残ります。|제목, 자막, 편집점, 음악 설정과 소재 정보만 공유해요. 원본 파일과 파일명은 각자의 기기에 남아요.|Only the title, captions, cuts, music settings and asset details are shared. Original files and filenames stay on each device.
同意後可互相提交剪輯清單。作品不會自動公開。|同意后可相互提交剪辑清单。作品不会自动公开。|同意後は互いに編集リストを提案できます。作品は自動公開されません。|동의하면 서로 편집 목록을 제안할 수 있어요. 작품은 자동 공개되지 않아요.|I agree to exchange cut lists. Nothing is published automatically.
完整提案|完整提案|提案全体|전체 제안|Full proposal
對方想一起剪接|对方想一起剪辑|共同編集のリクエスト|공동 편집 요청|Your coauthor would like to edit together
尚無可用的片段。可以先從字卡開始。|暂无可用片段。可以先从字幕卡开始。|利用できるクリップがありません。タイトルカードから始められます。|아직 사용 가능한 클립이 없어요. 자막 카드부터 시작할 수 있어요.|No clips available yet. You can start with a title card.
已另存為新的個人專案。|已另存为新的个人项目。|新しい個人プロジェクトに保存しました。|새 개인 프로젝트로 저장했어요.|Saved as a new personal project.
已有待審提案，請先回到共同剪接。|已有待审提案，请先回到共同剪辑。|確認待ちの提案があります。共同編集に戻ってください。|검토 중인 제안이 있어요. 공동 편집으로 돌아가세요.|A proposal is pending. Return to shared editing first.
從個人專案提案|从个人项目提案|個人プロジェクトから提案|개인 프로젝트로 제안|Use a personal project
從字卡開始|从字幕卡开始|タイトルカードで始める|자막 카드로 시작|Start with a title card
從本段開始（秒）|从本段开始（秒）|クリップの先頭から（秒）|클립 시작부터 (초)|Seconds into this clip
從第一人開啟起最多 24 小時。收回會刪除共同清單與提案，不能收回對方已取得的副本。|从第一人开启起最多 24 小时。撤销会删除共同清单与提案，无法收回对方已取得的副本。|最初の同意から最大24時間です。取り消すと共有リストと提案は削除されますが、取得済みのコピーは残ります。|첫 동의 시점부터 최대 24시간이에요. 철회하면 공동 목록과 제안이 삭제돼요. 이미 받은 사본은 회수할 수 없어요.|Access lasts up to 24 hours from the first grant. Revoking deletes the shared list and proposal. Copies already received cannot be recalled.
復原|撤销|元に戻す|실행 취소|Undo
我有分享權，已核對清單、素材指紋和收件人。|我有分享权，已核对清单、素材指纹和收件人。|共有する権利があり、リストと素材の指紋、送信先を確認しました。|공유할 권리가 있으며 목록과 소재 지문, 받는 사람을 확인했어요.|I have the right to share this list and checked its contents, fingerprints and recipient.
採用提案|采纳提案|提案を採用|제안 수락|Accept proposal
撤回後移除提案，保留共同版本。|撤回后移除提案，保留共同版本。|提案を取り下げ、共有版を維持します。|제안을 철회하고 기존 공동 버전을 유지해요.|Withdraw this proposal and keep the shared cut.
收到剪接提案|收到剪辑提案|編集提案が届きました|새 편집 제안|Editing proposal received
收回授權|撤销授权|許可を取り消す|권한 철회|Revoke access
會建立新的個人專案。若有素材，請在個人剪接台重新選取相同原檔。|会建立新的个人项目。如有素材，请在个人剪辑台重新选择相同原文件。|新しい個人プロジェクトを作成します。素材がある場合は、個人編集で同じ元ファイルを選び直してください。|새 개인 프로젝트를 만들어요. 소재가 있다면 개인 편집실에서 동일한 원본 파일을 다시 선택하세요.|Create a new personal project. If it has media, select the same original files again in the personal editor.
未送出的剪接草稿|未发送的剪辑草稿|未送信の編集案|보내지 않은 편집 초안|Unsent editing draft
查看清單|查看清单|リストを見る|목록 보기|View list
比對提案|对比提案|提案を比較|제안 비교|Compare proposal
等候對方同意|等待对方同意|相手の同意待ち|상대 동의 대기 중|Waiting for consent
等候對方審閱|等待对方审阅|相手の確認待ち|상대 검토 대기 중|Waiting for review
素材資料含種類、長度、大小與 SHA-256 指紋。持有原檔的人可以核對內容。|素材信息含类型、长度、大小与 SHA-256 指纹。持有原文件的人可以核对内容。|素材情報には種類、長さ、サイズ、SHA-256 指紋が含まれます。元ファイルを持つ人は照合できます。|소재 정보에는 종류, 길이, 크기, SHA-256 지문이 포함돼요. 원본을 가진 사람은 일치 여부를 확인할 수 있어요.|Asset details include type, duration, size and a SHA-256 fingerprint. Someone with the original can check for a match.
草稿只暫存於這個視窗。切換應用或斷線前，請先另存。|草稿仅暂存于此窗口。切换应用或断网前，请先另存。|下書きはこの画面にのみ一時保存されます。アプリを切り替えたり、接続を切る前に別名保存してください。|초안은 이 창에서만 임시로 유지돼요. 앱을 전환하거나 연결을 끊기 전에 복사해 두세요.|This draft only stays in this window. Save a copy before switching apps or disconnecting.
請核對字幕、片名、素材大小與時間。|请核对字幕、片名、素材大小与时间。|字幕、作品名、素材のサイズと時間を確認してください。|자막, 제목, 소재 크기와 시간을 확인하세요.|Check the captions, title, asset sizes and timing.
退回後移除提案，保留共同版本。|退回后移除提案，保留共同版本。|提案を却下し、共有版を維持します。|제안을 거절하고 기존 공동 버전을 유지해요.|Decline this proposal and keep the shared cut.
退回提案|退回提案|提案を却下|제안 거절|Decline proposal
這份提案會替換目前共同版。已另存的個人專案不會改動。|这份提案会替换当前共同版。已另存的个人项目不会改动。|この提案で共有版を置き換えます。保存済みの個人プロジェクトはそのままです。|이 제안으로 현재 공동 버전을 교체해요. 이미 저장한 개인 프로젝트는 그대로 유지돼요.|Replace the shared cut with this proposal. Saved personal projects stay unchanged.
這份清單和共同版本相同。|这份清单和共同版本相同。|共有版と同じリストです。|공동 버전과 동일한 목록이에요.|This list matches the shared cut.
這會清除雙方的共同清單、未送出的剪接草稿與待審提案。|这会清除双方的共同清单、未发送的剪辑草稿与待审提案。|共有リスト、未送信の編集案と確認待ちの提案を双方から削除します。|공동 목록, 보내지 않은 편집 초안 및 검토 중인 제안을 양쪽에서 모두 지워요.|Clear the shared list, unsent drafts and pending proposal for both participants.
重做|重做|やり直す|다시 실행|Redo
開啟共同剪接|开启共同剪辑|共同編集を許可|공동 편집 허용|Allow shared editing
字卡|字卡|タイトルカード|자막 카드|Title card
照片|照片|写真|사진|Photo
音訊|音频|音声|오디오|Audio
影片|视频|動画|동영상|Video
橫式 16∶9|横向 16∶9|横長 16∶9|가로 16∶9|Wide 16∶9
直式 9∶16|纵向 9∶16|縦長 9∶16|세로 9∶16|Vertical 9∶16
方形 1∶1|正方形 1∶1|正方形 1∶1|정사각형 1∶1|Square 1∶1
夜航|夜航|夜間飛行|야간 비행|Night flight
海霧|海雾|海霧|바다 안개|Sea mist
晚霞|晚霞|夕焼け|저녁노을|Sunset
套用變更|应用更改|変更を適用|변경 적용|Apply changes
還原欄位|还原字段|入力を元に戻す|입력 초기화|Reset fields
音量|音量|音量|음량|Volume
畫面比例|画面比例|画面比率|화면 비율|Aspect ratio
字卡底色|字卡底色|カードの背景|카드 배경|Card background
個人剪接台|个人剪辑台|個人編集室|개인 편집실|Personal editor
在這個瀏覽器剪接自己的素材。雙人試錄不會帶入，完成的影片也不會自動發佈。|在此浏览器剪辑自己的素材。不会带入双人试录，也不会自动发布视频。|このブラウザーで自分の素材を編集します。二人の試し録りは取り込まれません。作品は自動公開されません。|이 브라우저에서 내 미디어를 편집해요. 공동 시험 녹화는 가져오지 않고 완성된 영상도 자동으로 게시하지 않아요.|Edit your own media in this browser. Private takes stay separate and nothing is published automatically.
建立空白專案|建立空白项目|空のプロジェクトを作成|빈 프로젝트 만들기|Create blank project
從剪輯清單開始|从剪辑清单开始|編集リストから始める|편집 목록으로 시작|Start with a cut list
清單保存片序、字幕、時間和素材指紋。匯入後會另建專案，請重新選取相同原檔。|清单保存顺序、字幕、时间和素材指纹。导入后会新建项目，请重新选择相同原件。|リストに順序、字幕、時間と素材の指紋を保存します。読み込むと別のプロジェクトができます。同じ元ファイルを再選択してください。|목록에 순서, 자막, 시간과 파일 지문을 저장해요. 가져오면 새 프로젝트가 생겨요. 같은 원본을 다시 선택하세요.|A list contains clip order, captions, timing and file fingerprints. Import creates a separate project. Select the same originals again.
匯入清單|导入清单|リストを読み込む|목록 가져오기|Import list
從虛擬檔案選擇|从虚拟文件选择|仮想ファイルから選択|가상 파일에서 선택|Choose from Files
這一頁沒有剪輯清單。|这一页没有剪辑清单。|このページに編集リストはありません。|이 페이지에는 편집 목록이 없어요.|No cut lists on this page.
每份最多 48 段、合計 5 分鐘。每個身分最多 12 份，本機原檔共用 192 MiB。|每个项目最多 48 段，共 5 分钟。每个身份最多 12 个项目，本地原件共用 192 MiB。|1作品につき48本、合計5分まで。1つのプロフィールで12作品、保存した素材は合計192 MiBまでです。|프로젝트당 48개, 총 5분까지 가능해요. 프로필당 최대 12개 프로젝트와 총 192 MiB의 원본을 저장할 수 있어요.|Up to 48 clips and 5 minutes per project. Each profile has room for 12 projects and 192 MiB of local media in total.
請保留自己的原檔。清除網站資料會移除這台裝置上的專案與素材。|请保留原件。清除网站数据会移除此设备上的项目和素材。|元ファイルを保管してください。サイトデータを消去すると、この端末の作品と素材も消えます。|원본은 따로 보관하세요. 사이트 데이터를 지우면 이 기기의 프로젝트와 미디어가 삭제돼요.|Keep your originals. Clearing site data removes local projects and media.
這台裝置的專案|此设备的项目|この端末の作品|이 기기의 프로젝트|Projects on this device
待連結素材|待关联素材|未接続の素材|연결할 미디어|Missing media
繼續剪接|继续剪辑|編集を続ける|계속 편집|Continue editing
刪除專案|删除项目|作品を削除|프로젝트 삭제|Delete project
時間軸|时间轴|タイムライン|타임라인|Timeline
加入第一段素材或字卡，開始剪接。|添加第一段素材或字卡，开始剪辑。|最初の素材かタイトルカードを追加しましょう。|미디어나 자막 카드를 추가해서 시작하세요.|Add media or a title card to begin.
前移|前移|前へ移動|앞으로|Move earlier
後移|后移|後ろへ移動|뒤로|Move later
原檔長度|原件长度|元の長さ|원본 길이|Source duration
字幕|字幕|字幕|자막|Caption
字卡文字|字卡文字|カードの文字|카드 내용|Card text
起點（秒）|起点（秒）|開始（秒）|시작(초)|In (s)
終點（秒）|终点（秒）|終了（秒）|끝(초)|Out (s)
長度（秒）|长度（秒）|長さ（秒）|길이(초)|Length (s)
取景|取景|表示方法|화면 맞춤|Framing
顯示完整畫面|显示完整画面|全体を表示|전체 표시|Fit
填滿並裁邊|填满并裁边|端を切り抜いて拡大|잘라서 채우기|Crop to fill
淡入與淡出（秒）|淡入和淡出（秒）|フェードイン・アウト（秒）|페이드 인·아웃(초)|Fade in and out (s)
影片預設靜音。調高音量前，請確認原音適合使用。|视频默认静音。调高音量前，请确认原声适合使用。|動画は最初は無音です。音量を上げる前に、元の音声を使ってよいか確認してください。|동영상은 기본적으로 음소거돼요. 음량을 높이기 전에 원음을 사용해도 되는지 확인하세요.|Video starts muted. Check the original audio before turning up the volume.
在播放點分割|在播放点分割|再生位置で分割|재생 위치에서 분할|Split at playhead
複製片段|复制片段|クリップを複製|클립 복제|Duplicate clip
移除片段|移除片段|クリップを削除|클립 제거|Remove clip
配樂從指定位置開始，播放到原檔或影片結束。剪短影片後請核對起點。|配乐从指定位置开始，到原件或视频结束为止。剪短视频后请核对起点。|指定位置から音源または動画の終わりまで再生します。動画を短くしたら開始位置を確認してください。|배경 음악은 지정한 위치부터 원본이나 영상이 끝날 때까지 재생돼요. 영상을 줄였다면 시작점을 확인하세요.|Music plays from the chosen time until the track or movie ends. Check its start time after trimming.
影片起點（秒）|视频起点（秒）|動画内の開始位置（秒）|영상 시작점(초)|Start in movie (s)
音檔起點（秒）|音频起点（秒）|音源内の開始位置（秒）|오디오 시작점(초)|Start in audio (s)
目前配樂在片尾之後，匯出時聽不到。|配乐在片尾之后开始，导出时听不到。|音楽の開始位置が動画の後なので、書き出しても音楽は聞こえません。|음악이 영상 끝나고 시작해서 내보내도 들리지 않아요.|Music starts past the end and won’t be heard in the export.
更換配樂|更换配乐|音楽を差し替え|배경 음악 변경|Replace music
選擇配樂|选择配乐|音楽を選択|배경 음악 선택|Choose music
移除配樂|移除配乐|音楽を削除|배경 음악 제거|Remove music
匯出到裝置|导出到设备|端末に書き出す|기기로 내보내기|Export to device
請確認自己有權使用素材。輸出時保持畫面開啟，切換應用會停止。影片最大 144 MiB。|请确认有权使用素材。导出时保持画面打开，切换应用会停止。视频最大 144 MiB。|素材の使用権を確認してください。書き出し中にアプリを切り替えると停止します。動画は最大144 MiBです。|사용 권한을 확인하세요. 내보내는 중에 앱을 전환하면 중단돼요. 동영상은 최대 144 MiB예요.|Check your rights to the media. Keep this screen open during export. Switching apps stops it. Videos are limited to 144 MiB.
即時錄製影片|实时录制视频|リアルタイム録画|실시간 녹화|Record in real time
逐格影片 MOV|逐帧视频 MOV|コマごとに書き出す MOV|프레임별 MOV|Frame-by-frame MOV
混音 WAV|混音 WAV|ミックス WAV|믹스 WAV|Audio mix WAV
逐格影片 WebM|逐帧视频 WebM|コマ書き出し WebM|프레임별 WebM|Frame-by-frame WebM
逐格影片每秒 10 格，支援時可選較小的 WebM。即時錄製可能漏格，格式為 WebM 或 MP4。|逐帧视频每秒 10 帧，支持时可选较小的 WebM。实时录制可能丢帧，格式为 WebM 或 MP4。|コマ書き出しは毎秒10コマ。対応端末では軽い WebM を選べます。リアルタイム録画は WebM または MP4 で、コマ落ちする場合があります。|프레임별 출력은 초당 10프레임이며 지원 기기에서는 더 작은 WebM을 고를 수 있어요. 실시간 녹화는 WebM 또는 MP4 형식이며 프레임이 누락될 수 있어요.|Frame-by-frame movies use 10 fps. Choose a smaller WebM if supported. Live recording uses WebM or MP4 and may drop frames.
無法完成逐格 WebM，請改用逐格 MOV。|无法完成逐帧 WebM，请改用逐帧 MOV。|WebM の書き出しに失敗しました。MOV をお試しください。|프레임별 WebM을 내보낼 수 없어요. MOV를 사용하세요.|Could not export a frame-by-frame WebM. Try MOV.
剪輯清單 JSON|剪辑清单 JSON|編集リスト JSON|편집 목록 JSON|Cut list JSON
字幕 SRT|字幕 SRT|字幕 SRT|자막 SRT|Captions SRT
只寫入剪輯清單，含字幕和素材指紋。開啟雲端存檔時，這份文字檔會跟著同步。|仅写入剪辑清单，含字幕和素材指纹。开启云端存档时，这份文本文件会一起同步。|字幕と素材の指紋を含む編集リストだけを保存します。クラウド保存が有効なら、このテキストも同期されます。|자막과 파일 지문이 포함된 편집 목록만 저장해요. 클라우드 저장을 켜면 이 텍스트 파일도 동기화돼요.|Only the list is saved, including captions and file fingerprints. If cloud saves are on, this text file will sync.
檔案名稱|文件名称|ファイル名|파일 이름|File name
另存剪輯清單|另存剪辑清单|編集リストを別名保存|편집 목록을 다른 이름으로 저장|Save list as a copy
配樂|配乐|音楽|음악|Music
設定|设置|設定|설정|Settings
匯出|导出|書き出し|내보내기|Export
本機已保存|本地已保存|端末に保存済み|기기에 저장됨|Saved locally
選取指紋相同的原始檔案。重新連結後可在本機剪接，清單裡的時間點會保留。|选择指纹相同的原始文件。重新关联后可在本地剪辑，保留清单里的时间点。|指紋の一致する元ファイルを選択してください。再接続すると、時間を引き継いでこの端末で編集できます。|지문이 같은 원본을 선택하세요. 다시 연결하면 목록의 시간을 유지한 채 이 기기에서 편집할 수 있어요.|Choose the original with the same fingerprint. Relinking keeps your timing and enables local editing.
重新連結|重新关联|再接続|다시 연결|Relink
影片預覽|视频预览|動画プレビュー|영상 미리보기|Movie preview
播放點|播放点|再生位置|재생 위치|Playhead
＋ 影片|＋ 视频|＋ 動画|＋ 동영상|＋ Video
＋ 照片|＋ 照片|＋ 写真|＋ 사진|＋ Photo
＋ 音訊|＋ 音频|＋ 音声|＋ 오디오|＋ Audio
＋ 字卡|＋ 字卡|＋ カード|＋ 카드|＋ Title
選取後會保存整份原檔，包含未使用區段。影片或音訊上限 64 MiB 和 5 分鐘，照片上限 12 MiB。|选择后会保存整个原件，包括未使用部分。视频或音频上限 64 MiB 和 5 分钟，照片上限 12 MiB。|未使用部分も含めて元ファイル全体を保存します。動画・音声は64 MiB、5分まで。写真は12 MiBまでです。|사용하지 않은 부분을 포함한 원본 전체를 저장해요. 영상과 오디오는 64 MiB 및 5분, 사진은 12 MiB까지예요.|Selection saves the full original, including unused parts. Video and audio can be up to 64 MiB and 5 minutes. Photos can be up to 12 MiB.
加入字卡|添加字卡|カードを追加|카드 추가|Add card
所有專案|所有项目|すべての作品|모든 프로젝트|All projects
停止|停止|停止|중지|Stop
儲存到裝置|保存到设备|端末に保存|기기에 저장|Save to device
請核對名稱、字幕與字數。|请核对名称、字幕和字数。|名前、字幕と文字数を確認してください。|이름, 자막, 글자 수를 확인하세요.|Check the name, captions and character counts.
剪輯清單格式不符。|剪辑清单格式不符。|編集リストの形式が違います。|편집 목록 형식이 맞지 않아요.|Invalid cut list format.
請減少片段、片長或素材大小。|请减少片段、片长或素材大小。|クリップ数、長さ、または容量を減らしてください。|클립 수, 길이 또는 크기를 줄이세요.|Reduce the number, length or size of clips.
無法解碼這個檔案，請確認格式及裝置支援。|无法解码此文件，请确认格式及设备支持。|このファイルを読み込めません。形式と端末の対応を確認してください。|파일을 해독할 수 없어요. 형식과 기기 지원 여부를 확인하세요.|Can’t decode this file. Check its format and device support.
原檔長度須介於 0.3 秒和 5 分鐘。|原件长度须介于 0.3 秒和 5 分钟。|元ファイルの長さは0.3秒から5分までです。|원본 길이는 0.3초에서 5분 사이여야 해요.|The original must be between 0.3 seconds and 5 minutes.
圖片或影片解析度過高。|图片或视频分辨率过高。|画像か動画の解像度が高すぎます。|이미지나 영상 해상도가 너무 높아요.|Image or video resolution is too high.
每段至少 0.3 秒。請核對起點和終點。|每段至少 0.3 秒。请核对起点和终点。|各クリップは0.3秒以上必要です。開始と終了を確認してください。|클립당 최소 0.3초가 필요해요. 시작과 끝을 확인하세요.|Each clip needs at least 0.3 seconds. Check the in and out points.
請核對音量和淡入淡出時間，每側最多兩秒或片段的一半。|请核对音量和淡入淡出时间，每侧最多两秒或片段的一半。|音量とフェード時間を確認してください。各端で2秒以内、長さの半分までです。|음량과 페이드 시간을 확인하세요. 각 끝에서 2초와 클립 절반 중 더 짧은 쪽이 한도예요.|Check volume and fades. Each fade can last up to two seconds or half the clip, whichever is shorter.
此身分已達 12 份專案。|此身份已达 12 个项目。|このプロフィールは上限の12作品に達しました。|이 프로필은 프로젝트 12개 한도에 도달했어요.|This profile has reached 12 projects.
目前身分或頁面已切換。|当前身份或页面已切换。|プロフィールかページが切り替わりました。|프로필이나 페이지가 바뀌었어요.|The profile or page has changed.
請在可寫入的分頁操作。|请在可写入的标签页操作。|書き込み可能なタブで操作してください。|쓰기 가능한 탭에서 작업하세요.|Use the tab with write access.
儲存空間不足，專案未變更。|存储空间不足，项目未更改。|保存容量が足りません。作品は変更されませんでした。|저장 공간이 부족해요. 프로젝트는 그대로예요.|Not enough storage. The project is unchanged.
需要重新連結原檔。|需要重新关联原件。|元ファイルを再接続してください。|원본을 다시 연결하세요.|Relink the original file.
無法讀寫本機素材，請確認瀏覽器允許儲存。|无法读写本地素材，请确认浏览器允许存储。|端末の素材を読み書きできません。ブラウザーの保存許可を確認してください。|기기의 미디어에 접근할 수 없어요. 브라우저의 저장 권한을 확인하세요.|Can’t access local media. Check your browser’s storage permissions.
另一個分頁已修改或刪除專案。請重新整理後核對。|另一个标签页已修改或删除项目。请刷新后核对。|別のタブで変更または削除されました。再読み込みして確認してください。|다른 탭에서 프로젝트를 수정하거나 삭제했어요. 새로 고침 후 확인하세요.|Another tab changed or deleted this project. Refresh and check it again.
原檔指紋不符，未變更專案。|原件指纹不符，项目未更改。|元ファイルの指紋が一致しません。作品は変更されませんでした。|원본 지문이 달라요. 프로젝트는 변경되지 않았어요.|Fingerprint mismatch. The project is unchanged.
檔案過大或沒有內容。|文件过大或没有内容。|ファイルが大きすぎるか空です。|파일이 너무 크거나 비어 있어요.|The file is too large or empty.
請在選取的片段內分割，兩側各留至少 0.3 秒。|请在所选片段内分割，两侧各留至少 0.3 秒。|選んだクリップの中で分割し、両側に0.3秒以上残してください。|선택한 클립 안에서 양쪽에 0.3초 이상 남도록 분할하세요.|Split the selected clip with at least 0.3 seconds on each side.
無法解碼或播放音訊。若影片沒有原音，請把該段音量調為零。|无法解码或播放音频。若视频没有原声，请将这段音量调为零。|音声を再生できません。音声がない動画なら音量をゼロにしてください。|오디오를 해독하거나 재생할 수 없어요. 무음 동영상이라면 음량을 0으로 설정하세요.|Can’t decode or play audio. Set the clip volume to zero if the video has no sound.
沒有可匯出的聲音。|没有可导出的声音。|書き出せる音声がありません。|내보낼 소리가 없어요.|There’s no sound to export.
裝置未能即時錄製，請改用逐格輸出。|设备未能实时录制，请改用逐帧导出。|端末の処理が追いつきません。コマごとに書き出してください。|실시간 녹화가 지연됐어요. 프레임별 내보내기를 사용하세요.|This device couldn’t keep up. Try frame-by-frame export.
無法即時錄製，請改用逐格輸出。|无法实时录制，请改用逐帧导出。|リアルタイム録画ができません。コマごとに書き出してください。|실시간 녹화가 안 돼요. 프레임별 내보내기를 사용하세요.|Real-time recording failed. Try frame-by-frame export.
無法輸出或已超過 144 MiB，請縮短後重試。|无法导出或已超过 144 MiB，请缩短后重试。|書き出しに失敗したか144 MiBを超えました。短くして再試行してください。|내보내기에 실패했거나 144 MiB를 넘었어요. 길이를 줄이고 다시 시도하세요.|Export failed or exceeded 144 MiB. Shorten the movie and try again.
請先套用變更或還原欄位。|请先应用更改或还原字段。|先に変更を適用するか入力を戻してください。|먼저 변경을 적용하거나 입력을 초기화하세요.|Apply changes or reset the fields first.
無法讀寫虛擬檔案，請核對名稱、版本和可用空間。|无法读写虚拟文件，请核对名称、版本和可用空间。|仮想ファイルにアクセスできません。名前、版と空き容量を確認してください。|가상 파일에 접근할 수 없어요. 이름, 버전과 남은 공간을 확인하세요.|Can’t access Files. Check the name, version and available space.
操作未完成，請重試。|操作未完成，请重试。|完了できませんでした。もう一度お試しください。|작업이 완료되지 않았어요. 다시 시도하세요.|Operation incomplete. Try again.
處理音訊…|处理音频…|音声処理中…|오디오 처리 중…|Mixing audio…
逐格輸出中…|逐帧导出中…|コマごとに書き出し中…|프레임별 내보내기 중…|Exporting frames…
播放中…|播放中…|再生中…|재생 중…|Playing…
放棄尚未套用的欄位變更？|放弃尚未应用的字段更改？|未適用の入力を破棄しますか？|적용하지 않은 입력을 버릴까요?|Discard unapplied edits?
另建本機專案？清單內不含素材，需另行連結原檔。|另建本地项目？清单不含素材，需另行关联原件。|端末に別の作品を作りますか？素材は含まれていないので再接続が必要です。|새 로컬 프로젝트를 만들까요? 목록에는 미디어가 없어 원본을 다시 연결해야 해요.|Create a separate local project? Lists don’t include media. Relink the originals afterwards.
在虛擬檔案建立剪輯清單？若已開啟雲端存檔，字幕及素材指紋會一起同步。|在虚拟文件创建剪辑清单？若已开启云端存档，字幕和素材指纹会一起同步。|仮想ファイルにリストを作りますか？クラウド保存が有効なら字幕と素材の指紋も同期されます。|가상 파일에 편집 목록을 만들까요? 클라우드 저장이 켜져 있으면 자막과 파일 지문도 동기화돼요.|Save a cut list in Files? With cloud saves on, captions and file fingerprints will sync.
更換配樂並清除不再使用的本機副本？|更换配乐并清除不再使用的本地副本？|音楽を差し替え、使わなくなった端末のコピーを削除しますか？|배경 음악을 바꾸고 더 이상 사용하지 않는 로컬 사본을 지울까요?|Replace music and remove unused local copies?
錄製中…|录制中…|録画中…|녹화 중…|Recording…
檔案已備妥，請選擇儲存到裝置。|文件已备妥，请选择保存到设备。|準備できました。端末に保存してください。|파일이 준비됐어요. 기기에 저장하세요.|File ready. Choose Save to device.
移除整份專案及其在剪接台的素材副本？此操作無法復原。|移除整个项目及其在剪辑台的素材副本？此操作无法撤销。|作品全体と編集用の素材コピーを削除しますか？元に戻せません。|프로젝트 전체와 편집실의 미디어 사본을 삭제할까요? 되돌릴 수 없어요.|Delete this project and its media copies in the editor? This can’t be undone.
移除配樂並清除不再使用的本機副本？|移除配乐并清除不再使用的本地副本？|音楽と使わなくなった端末のコピーを削除しますか？|배경 음악과 더 이상 사용하지 않는 로컬 사본을 지울까요?|Remove music and delete unused local copies?
移除片段並清除不再使用的本機副本？|移除片段并清除不再使用的本地副本？|クリップと使わなくなった端末のコピーを削除しますか？|클립과 더 이상 사용하지 않는 로컬 사본을 지울까요?|Remove this clip and delete unused local copies?
準備播放與輸出…|准备播放和导出…|再生・書き出しを準備中…|재생 및 내보내기 준비 중…|Preparing playback and export…
核對素材…|核对素材…|素材を確認中…|미디어 확인 중…|Checking media…
剪接你自己的影片、照片與聲音。加入字幕和配樂，在本機匯出。|剪辑自己的视频、照片和声音。添加字幕和配乐，在本地导出。|自分の動画、写真、音声を編集。字幕と音楽を加えて端末で書き出せます。|내 영상, 사진, 소리를 편집하세요. 자막과 음악을 넣고 기기에서 내보낼 수 있어요.|Cut your own videos, photos and sounds. Add captions and music, then export on this device.
開啟剪接台|打开剪辑台|編集室を開く|편집실 열기|Open editor
雙人試錄|双人试录|二人で試し録り|둘이서 시험 녹화|Private takes
放棄未送出的試錄？|放弃未发送的试录？|未送信のテイクを破棄しますか？|보내지 않은 녹화를 버릴까요?|Discard your unsent take?
未開放|未开放|オフ|꺼짐|Off
只交換聲音|只交换声音|音声のみ|음성만 공유|Audio only
交換聲音與短片|交换声音与短片|音声と動画|음성과 동영상 공유|Audio and video
保留這裡|保留这里|ここはそのまま|이 부분 유지|Keep this part
停頓一下|停顿一下|一拍置く|잠깐 쉬기|Add a pause
放慢一點|放慢一点|少しゆっくり|조금 느리게|Slow down a little
加快一點|加快一点|少し速く|조금 빠르게|Speed up a little
再試一次|再试一次|もう一度|한 번 더|Try again
再清楚一些|再清楚一些|もう少しはっきり|좀 더 또렷하게|A little clearer
調整取景|调整取景|構図を調整|구도 조정|Adjust framing
試音|试音|試し録音|시험 녹음|Voice take
有聲短片|有声短片|音声付き動画|소리 있는 동영상|Video with sound
無聲短片|无声短片|無音動画|무음 동영상|Silent video
合作對象|合作对象|共同制作者|공동 작업자|Partner
限這份合作，最長 24 小時。只開放雙方共同同意的範圍。試錄不會加入劇本、另存副本或公開展演。|仅限这份合作，最长 24 小时。只开放双方共同同意的范围。试录不会加入剧本、另存副本或公开展演。|この共同制作で最長24時間、二人が同意した範囲だけ共有します。台本、保存したコピー、公開公演には含まれません。|이 작업에서 최대 24시간, 두 사람이 모두 동의한 범위에서만 공유해요. 대본, 별도 저장본, 공개 공연에는 포함되지 않아요.|For this project only, up to 24 hours. Only modes you both allow are enabled. Takes stay out of the script, saved copies and public shows.
任一方可關閉試錄並清除雙方片段與標記。已聽見、看過或另行錄製的內容無法收回。|任一方可关闭试录并清除双方片段与标记。已听见、看过或另行录制的内容无法收回。|どちらからでも共有をオフにして、両方のテイクと目印を消せます。見聞きした内容や別途録画したものは回収できません。|누구든 공유를 끄고 둘의 영상, 음성, 표시를 지울 수 있어요. 이미 보고 들었거나 따로 녹화한 내용은 회수할 수 없어요.|Either person can turn this off and erase all takes and markers. You cannot recall what someone has seen, heard or recorded separately.
我的選擇|我的选择|自分の設定|내 선택|My choice
對方的選擇|对方的选择|相手の設定|상대방의 선택|Partner’s choice
等待對方選擇。尚未開放上傳或播放。|等待对方选择。尚未开放上传或播放。|相手の選択待ちです。まだアップロードや再生はできません。|상대방의 선택을 기다려요. 아직 올리거나 재생할 수 없어요.|Waiting for your partner. Upload and playback are off.
這是較早稿件的試錄。|这是较早稿件的试录。|以前の原稿のテイクです。|이전 원고의 녹화예요.|From an earlier draft.
時間標記|时间标记|時間マーカー|시간 표시|markers
讀取試錄|读取试录|テイクを読み込む|녹화 불러오기|Load take
撤回片段|撤回片段|テイクを取り消す|공유 취소|Withdraw take
準備試錄|准备试录|試し録りを準備|녹화 준비|Prepare a take
每人每份稿件同時一段，每日最多送出八段。關閉視窗或切到背景會清除未送出的試錄。|每人每份稿件同时一段，每日最多发送八段。关闭窗口或切到后台会清除未发送的试录。|各原稿に一人一件、送信は一日計8件まで。画面を閉じるか、別の画面に移ると未送信のテイクは消えます。|원고마다 한 사람당 한 건, 하루 총 여덟 건까지 보낼 수 있어요. 창을 닫거나 다른 화면으로 전환하면 보내지 않은 녹화는 지워져요.|One take each per draft, eight sends per day in total. Closing this window or switching away clears your unsent take.
關閉並清除試錄|关闭并清除试录|オフにしてすべて消す|끄고 녹화 모두 지우기|Turn off and erase takes
先在共同稿寫下一句台詞或文字。|先在共同稿写下一句台词或文字。|先に共同原稿に台詞か文章を書いてください。|먼저 공동 원고에 대사나 글을 적어 주세요.|Write a line in the shared draft first.
對照文字|对照文字|対応する文章|참고 문구|Reference line
按錄製才要求裝置權限。最長六秒，先在這裡預覽。|点录制才请求设备权限。最长六秒，先在这里预览。|録音か録画を選ぶと機器の許可を求めます。最長6秒、ここで確認できます。|녹음을 누르거나 촬영을 시작해야 기기 권한을 요청해요. 최대 6초, 여기서 먼저 확인하세요.|Device access is requested when you choose to record. Preview up to six seconds here.
錄製聲音|录制声音|録音|음성 녹음|Record audio
拍攝無聲短片|拍摄无声短片|無音で録画|무음 촬영|Record silent video
拍攝有聲短片|拍摄有声短片|音声付きで録画|소리와 함께 촬영|Record video with sound
選擇音訊檔|选择音频文件|音声ファイルを選ぶ|오디오 파일 선택|Choose audio file
匯入影片畫面|导入视频画面|映像だけ読み込む|동영상 화면만 가져오기|Import video without sound
檔案限一分鐘、12 MiB 內，取開頭最多六秒。影片只匯入畫面。請不要錄下私人資訊。|文件限一分钟、12 MiB 内，取开头最多六秒。视频只导入画面。请不要录下私人信息。|1分以内、12 MiBまで。冒頭の最大6秒を使います。動画は映像のみです。個人情報を録らないでください。|1분, 12 MiB 이내의 파일에서 처음 6초까지만 사용해요. 동영상은 화면만 가져와요. 개인 정보를 녹음하거나 촬영하지 마세요.|Files up to one minute and 12 MiB. Only the first six seconds are used. Video files lose their audio. Keep personal information out of recordings.
取消|取消|キャンセル|취소|Cancel
確認分享範圍|确认分享范围|共有範囲を確定|공유 범위 확인|Confirm sharing scope
確定清除雙方的全部試錄、標記和授權？共同稿會保留。|确定清除双方的全部试录、标记和授权？共同稿会保留。|二人のテイク、目印、許可をすべて消しますか？共同原稿は残ります。|둘의 녹화, 표시, 권한을 모두 지울까요? 공동 원고는 유지돼요.|Erase all takes, markers and permissions for both of you? The shared draft stays.
確認清除|确认清除|消去する|지우기 확인|Confirm erasure
撤回會刪除這個片段及雙方的時間標記。|撤回会删除这个片段及双方的时间标记。|取り消すとこのテイクと二人の目印が消えます。|취소하면 이 녹화와 둘의 시간 표시가 지워져요.|Withdrawing deletes this take and both sets of markers.
確認撤回|确认撤回|取り消す|공유 취소 확인|Confirm withdrawal
播放|播放|再生|재생|Play
時間位置|时间位置|再生位置|재생 위치|Playback position
移除標記|移除标记|目印を外す|표시 지우기|Remove marker
請確認片段與收件人。只送出這段試錄，沒有原始檔名。|请确认片段与收件人。只发送这段试录，没有原始文件名。|内容と宛先を確認してください。このテイクだけを元のファイル名なしで送ります。|내용과 받는 사람을 확인하세요. 이 녹화만 보내고 원래 파일 이름은 보내지 않아요.|Check the take and the recipient. Only this take will be sent. The original filename stays private.
我有分享權，已取得錄製同意並確認不含私人資訊。|我有分享权，已取得录制同意并确认不含私人信息。|共有する権利と収録の同意があり、個人情報が含まれないことを確認しました。|공유 권한이 있고 녹음 또는 촬영 동의를 받았으며 개인 정보가 없음을 확인했어요.|I have the right to share, consent to record and have checked that the take contains no personal information.
捨棄這段|舍弃这段|破棄|이 녹화 버리기|Discard take
確認送出試錄|确认发送试录|テイクを送信|확인 후 전송|Confirm and send
這裡已有你的標記。|这里已有你的标记。|すでに目印を付けた位置です。|이미 표시한 위치예요.|You already marked this point.
每段最多八個標記。|每段最多八个标记。|一人一件につき目印は8つまでです。|한 건에 여덟 개까지 표시할 수 있어요.|Up to eight markers each per take.
加入標記|添加标记|目印を付ける|표시 추가|Add marker
標記內容|标记内容|目印の内容|표시 내용|Marker note
等待裝置授權…|等待设备授权…|機器の許可待ち…|기기 권한 대기 중…|Waiting for device permission…
停止並預覽|停止并预览|停止して確認|중지하고 확인|Stop and preview
錄製中|录制中|収録中|녹화 중|Recording
正在本機讀取…|正在本地读取…|この端末で読み込み中…|기기에서 불러오는 중…|Reading on this device…
暫停|暂停|一時停止|일시 정지|Pause
裝置無法錄製或播放，請檢查權限，也可以選擇檔案。|设备无法录制或播放，请检查权限，也可以选择文件。|収録か再生ができません。機器の許可を確認するか、ファイルを選んでください。|녹화 또는 재생할 수 없어요. 권한을 확인하거나 파일을 선택하세요.|Recording or playback unavailable. Check device permissions or choose a file.
請至少錄製半秒鐘。|请至少录制半秒钟。|0.5秒以上収録してください。|0.5초 이상 녹화하세요.|Record at least half a second.
無法讀取，請選擇此瀏覽器可播放的短檔案。|无法读取，请选择此浏览器可播放的短文件。|読み込めません。このブラウザで再生できる短いファイルを選んでください。|읽을 수 없어요. 브라우저에서 재생 가능한 짧은 파일을 선택하세요.|Cannot read this file. Choose a short file your browser can play.
請先播放試錄再送出。|请先播放试录再发送。|送信の前にテイクを再生してください。|전송하기 전에 먼저 재생하세요.|Play the take before sending.
請先核對內容和分享權。|请先核对内容和分享权。|内容と共有権限を確認してください。|먼저 내용과 공유 권한을 확인하세요.|Check the content and sharing rights first.
試錄授權已變更，請重新核對。|试录授权已变更，请重新核对。|共有範囲が変わりました。再確認してください。|공유 권한이 변경됐어요. 다시 확인하세요.|Take permissions changed. Please review them again.
請先撤回自己的上一段試錄。|请先撤回自己的上一段试录。|先に前のテイクを取り消してください。|먼저 이전 녹화를 취소하세요.|Withdraw your previous take first.
只能撤回自己的試錄。|只能撤回自己的试录。|取り消せるのは自分のテイクだけです。|내가 보낸 녹화만 취소할 수 있어요.|You can only withdraw your own take.
需雙方同意|需双方同意|二人の許可が必要|두 사람 모두 동의 필요|Both must agree
對方已選擇分享範圍|对方已选择分享范围|相手が共有範囲を選びました|상대방이 공유 범위를 선택했어요|Partner has chosen a scope
片段|片段|テイク|녹화|takes
雙人試錄開發中|双人试录开发中|二人での試し録りは開発中|둘이서 시험 녹화 개발 중|Private takes in development
處理中…|处理中…|処理中…|처리 중…|Working…
關閉|关闭|閉じる|닫기|Close
重試|重试|再試行|다시 시도|Retry
真人好友|真人好友|友達|친구|Link friends
返回|返回|戻る|뒤로|Back
登入雲端帳號|登录云端账号|クラウドにログイン|클라우드 로그인|Sign in to cloud
選擇好友|选择好友|フレンドを選ぶ|친구 선택|Choose a friend
已保存在虛擬檔案。|已保存在虚拟文件。|仮想ファイルに保存しました。|가상 파일에 저장했습니다.|Saved in Files.
虛擬檔案|虚拟文件|仮想ファイル|가상 파일|Files
分鏡劇場|分镜剧场|絵コンテ劇場|스토리보드 극장|Story Stage
另存副本|另存副本|複製|사본 저장|Save a copy
暮色天台|暮色天台|夕暮れの屋上|해 질 녘 옥상|Rooftop at dusk
海岬燈塔|海岬灯塔|岬の灯台|곶의 등대|Coastal lighthouse
日落車站|日落车站|夕日の駅|노을 지는 역|Sunset station
深夜書屋|深夜书屋|深夜の書斎|한밤의 서재|Midnight library
星河山谷|星河山谷|星空の谷|별빛 계곡|Valley of stars
素色舞台|素色舞台|無地の舞台|단색 무대|Plain stage
平常|平常|普通|평온|Neutral
開心|开心|喜び|기쁨|Happy
生氣|生气|怒り|화남|Angry
難過|难过|悲しみ|슬픔|Sad
驚訝|惊讶|驚き|놀람|Surprised
害羞|害羞|照れ|수줍음|Shy
放鬆|放松|リラックス|편안함|Relaxed
思考|思考|考え中|생각 중|Thoughtful
旁白|旁白|語り|해설|Narration
場景|场景|場面|장면|Scene
舞台名|舞台名|舞台名|배역명|Stage name
角色|角色|役|역할|Role
舞台背景|舞台背景|舞台背景|무대 배경|Backdrop
台詞|台词|台詞|대사|Line
分支選項|分支选项|分岐を選ぶ|선택지 만들기|Branching choices
在此結局|在此结局|ここで終了|여기서 끝내기|End here
接下一幕|接下一幕|次の場面へ|다음 장면|Next scene
劇本|剧本|台本|대본|Scripts
已結束|已结束|終了|종료|Closed
請先登入 WARMTH 雲端帳號。|请先登录 WARMTH 云端账号。|WARMTH クラウドアカウントでログインしてください。|WARMTH 클라우드 계정으로 로그인하세요.|Sign in with a WARMTH cloud account.
帳號已切換，請重新開啟。|账号已切换，请重新开启。|アカウントが切り替わりました。開き直してください。|계정이 변경됐어요. 다시 여세요.|Account changed. Reopen this app.
請檢查必填欄位。|请检查必填栏位。|必須項目を確認してください。|필수 항목을 확인하세요.|Check the required fields.
操作過於頻繁，請稍後再試。|操作过于频繁，请稍后再试。|操作が続いています。少し待ってからお試しください。|요청이 너무 잦습니다. 잠시 후 다시 시도하세요.|Too many requests. Try again shortly.
請檢查字數、重複的角色名及分支。所有場景都須可到達且能通往結局。|请检查字数、重复的角色名及分支。所有场景都须可到达且能通往结局。|文字数、役名の重複、分岐を確認してください。すべての場面を訪れることができ、結末に進める必要があります。|글자 수, 중복 배역 이름, 분기를 확인하세요. 모든 장면에 도달할 수 있고 각 장면에서 결말로 갈 수 있어야 합니다.|Check lengths, duplicate names and branches. Every scene must be reachable and lead to an ending.
請先核對上一筆操作。|请先核对上一笔操作。|前の操作の結果を先に確認してください。|바로 전 동작의 결과를 먼저 확인하세요.|Check the previous action first.
虛擬檔案空間不足。|虚拟文件空间不足。|仮想ファイルの空き容量が足りません。|가상 파일에 남은 공간이 부족합니다.|Not enough space in Files.
操作未完成，請重新整理後再試。|操作未完成，请重新整理后再试。|操作を完了できません。更新して再試行してください。|작업이 완료되지 않았습니다. 새로고침 후 다시 시도하세요.|Couldn’t finish. Refresh and try again.
重新整理|重新整理|更新|새로 고침|Refresh
查收據|查收据|結果を確認|수신 확인|Check receipt
上一頁|上一页|前へ|이전|Previous
下一頁|下一页|次へ|다음|Next
搜尋|搜索|検索|검색|Search
進行中|进行中|進行中|진행 중|In play
已撤回|已撤回|取り下げ済み|철회됨|Withdrawn
我|我|自分|나|Me
取消邀請|取消邀请|招待を取り消す|초대 취소|Cancel invite
接受邀請|接受邀请|招待を承諾|초대 수락|Accept invite
檔名|档名|ファイル名|파일 이름|File name
另存到虛擬檔案|另存到虚拟文件|仮想ファイルに保存|가상 파일에 저장|Save to virtual files
提出修改|提出修改|変更を提案|수정 제안|Suggest an edit
放棄尚未送出的修改？|放弃尚未送出的修改？|未送信の変更を破棄しますか？|보내지 않은 수정을 버릴까요?|Discard the unsent edit?
雙人創作室|双人创作室|ふたりの創作室|둘이 쓰는 작업실|Writing room
本機預覽|本机预览|この端末でプレビュー|이 기기에서 미리 보기|Local preview
確認分享內容|确认分享内容|共有内容を確認|공유 내용 확인|Review what you’ll share
操作已確認。|操作已确认。|操作を確認しました。|작업을 확인했어요.|Action confirmed.
核對提案|核对提案|提案を確認|제안 검토|Review suggestion
停止追蹤不會撤銷已送達的操作。請先確認合作清單。|停止追踪不会撤销已送达的操作。请先确认合作清单。|追跡を止めても送信済みの操作は取り消されません。先に共同作品を確認してください。|추적을 멈춰도 이미 전달된 작업은 취소되지 않아요. 먼저 협업 목록을 확인하세요.|Stopping tracking won’t undo a delivered action. Check your projects first.
作品名稱|作品名称|作品名|작품명|Title
段落|段落|段落|문단|Paragraph
說話者|说话者|話者|화자|Speaker
情緒|情绪|感情|감정|Emotion
前往場景|前往场景|移動先|이동할 장면|Target scene
空行|空行|空行|빈 줄|Blank line
共同編劇|共同编剧|共同脚本|공동 각본|Co-write a script
共同寫作|共同写作|共同執筆|공동 집필|Co-write a text
文字稿|文字稿|原稿|원고|Text
已邀請|已邀请|招待済み|초대함|Invited
邀請你加入|邀请你加入|招待が届いています|초대받음|Invitation received
合作中|合作中|共同執筆中|협업 중|In progress
已拒絕|已拒绝|辞退済み|거절함|Declined
已逾時|已超时|期限切れ|만료됨|Expired
連線中斷，請檢查網路後再試。|连线中断，请检查网络后再试。|接続が切れました。ネットワークを確認してください。|연결이 끊겼어요. 네트워크를 확인하고 다시 시도하세요.|Connection lost. Check your network and try again.
伺服器暫時無法回應。|服务器暂时无法回应。|サーバーが応答していません。|서버가 잠시 응답하지 않아요.|Server temporarily unavailable.
雲端服務尚未開通。|云端服务尚未开通。|クラウドはまだ利用できません。|아직 클라우드 서비스를 이용할 수 없어요.|Cloud service is not available yet.
內容過大，請分成較小的稿件。|内容过大，请分成较小的稿件。|容量が大きすぎます。原稿を分けてください。|용량이 너무 커요. 원고를 나눠 주세요.|This draft is too large. Split it into smaller drafts.
請核對好友關係與邀請。雙方須開啟私聊和邀請，且原邀請仍然有效。|请核对好友关系与邀请。双方须开启私聊和邀请，且原邀请仍然有效。|友達関係と元の招待を確認してください。両者の個別チャットと招待が有効である必要があります。|친구 관계와 원래 초대를 확인하세요. 두 사람 모두 개인 채팅과 초대를 켜야 해요.|Check the friendship and original invitation. Both of you must allow private chats and invites.
共同稿已更新，請再次核對。|共同稿已更新，请再次核对。|共同原稿が更新されました。もう一度確認してください。|공동 원고가 변경되었어요. 다시 확인하세요.|The shared draft changed. Review it again.
請確認這次操作。|请确认这次操作。|この操作を確認してください。|이 작업을 확인하세요.|Confirm this action.
好友資料已變動，請重新選擇。|好友资料已变动，请重新选择。|友達の情報が変わりました。もう一度選択してください。|친구 정보가 변경되었어요. 다시 선택하세요.|Your friend’s details changed. Select them again.
請檢查稿件格式與大小。|请检查稿件格式与大小。|原稿の形式と容量を確認してください。|원고 형식과 용량을 확인하세요.|Check the draft format and size.
每人最多保留 12 筆待核對提案。|每人最多保留 12 笔待核对提案。|確認待ちの提案は一人12件までです。|한 사람당 검토 대기 중인 제안은 최대 12개예요.|Each writer can have 12 suggestions in review.
這一段已經有你的提案。|这一段已经有你的提案。|ここにはすでにあなたの提案があります。|이미 이 부분에 제안을 보냈어요.|You already have a suggestion here.
同一份稿件已邀請這位好友，請查看合作清單。|同一份稿件已邀请这位好友，请查看合作清单。|この原稿にはすでに同じ友達を招待しました。共同作品を確認してください。|이 원고에 이미 같은 친구를 초대했어요. 협업 목록을 확인하세요.|You’ve already invited this friend to this draft. Check your projects.
請修改內容，並檢查空白、長度與換行。|请修改内容，并检查空白、长度与换行。|内容を変更し、空白、長さ、改行を確認してください。|내용을 수정하고 공백, 길이, 줄바꿈을 확인하세요.|Make a change and check spacing, length and line breaks.
這個位置已經修改過，請重新比對後再提案。|这个位置已经修改过，请重新比对后再提案。|この箇所は変更済みです。もう一度比較し、提案し直してください。|이 부분은 이미 수정됐어요. 다시 비교한 다음 새로 제안하세요.|This passage changed. Compare it again before making a new suggestion.
重試內容不一致，請先查看合作清單。|重试内容不一致，请先查看合作清单。|再送内容が異なります。先に共同作品を確認してください。|다시 보낼 내용이 달라요. 먼저 협업 목록을 확인하세요.|The retry differs from the original. Check your projects first.
請移除連結、長數字、聯絡資料或不適合分享的內容。|请移除连结、长数字、联络资料或不适合分享的内容。|リンク、長い数字、連絡先、共有に適さない内容を削除してください。|링크, 긴 숫자, 연락처, 공유하기 부적절한 내용을 삭제하세요.|Remove links, long numbers, contact details or unsuitable content.
暫時找不到收據，請先核對合作清單。|暂时找不到收据，请先核对合作清单。|受領記録が見つかりません。先に共同作品を確認してください。|아직 확인 기록을 찾을 수 없어요. 먼저 협업 목록을 확인하세요.|No receipt found yet. Check your projects first.
文字稿限 120 行，每行 800 字，合計 8,000 字。請移除定位字元及只有空格的行。|文字稿限 120 行，每行 800 字，合计 8,000 字。请移除定位字元及只有空格的行。|原稿は120行、1行800字、計8,000字以内です。タブや空白だけの行を削除してください。|원고는 120줄, 줄당 800자, 총 8,000자까지 가능해요. 탭과 공백만 있는 줄을 지워 주세요.|Use up to 120 lines, 800 characters per line and 8,000 in total. Remove tabs and lines containing only spaces.
找不到檔案，可能已移至回收站。|找不到文件，可能已移至回收站。|ファイルが見つかりません。ゴミ箱を確認してください。|파일을 찾을 수 없어요. 휴지통을 확인하세요.|File not found. Check the recycle bin.
原稿已變動，請重新選稿。|原稿已变动，请重新选稿。|原稿が変わりました。もう一度選択してください。|원고가 변경되었어요. 다시 선택하세요.|The source changed. Choose it again.
檔名重複，請換個名稱。|档名重复，请换个名称。|別のファイル名を使ってください。|이미 있는 파일명이에요. 다른 이름을 선택하세요.|That filename is in use. Choose another.
請檢查檔名長度和特殊字元。|请检查档名长度和特殊字元。|ファイル名の長さと特殊文字を確認してください。|파일명 길이와 특수 문자를 확인하세요.|Check the filename length and special characters.
選稿|选稿|原稿を選ぶ|원고 선택|Pick a draft
合作清單|合作清单|共同作品|협업 목록|Projects
一起寫完下一段。文字和台詞，每次修改都由彼此核對。|一起写完下一段。文字和台词，每次修改都由彼此核对。|次の一段を一緒に。文章も台詞も、変更は二人で確認します。|다음 단락을 함께 써 보세요. 글과 대사를 고칠 때마다 서로 검토해요.|Write the next passage together. Review each change to prose and dialogue.
從原稿開始|从原稿开始|原稿から始める|원고로 시작|Start with a draft
繼續合作|继续合作|共同執筆を続ける|협업 계속하기|Resume
選一份原稿|选一份原稿|原稿を選ぶ|원고 선택|Choose a draft
先到虛擬檔案寫文字稿，或在劇場準備一份能演出的劇本。預覽只在這台裝置進行。|先到虚拟文件写文字稿，或在剧场准备一份能演出的剧本。预览只在这台设备进行。|ファイルで文章を書くか、劇場で上演できる脚本を用意しましょう。プレビューはこの端末内だけです。|파일에서 글을 쓰거나 극장에서 공연 가능한 각본을 준비하세요. 미리 보기는 이 기기에서만 진행돼요.|Write a text in Files or prepare a playable script in Theatre. The preview stays on this device.
來自好友|来自好友|友達から|친구에게서|From friends
每次只邀請一人。好友接受後可以閱讀、提案、核准和另存共同稿。|每次只邀请一人。好友接受后可以阅读、提案、核准和另存共同稿。|招待は一人ずつ。参加した友達は原稿の閲覧、提案、承認、別名保存ができます。|친구 한 명씩 초대하세요. 참여한 친구는 읽고, 제안하고, 승인하고, 사본을 저장할 수 있어요.|Invite one friend. Once they accept, they can read, suggest, approve and save a copy.
收到的邀請|收到的邀请|届いた招待|받은 초대|Invitations
合作需要雲端帳號。稿件不會自動公開或交給 AI，原稿與個人備註保留在本機。|合作需要云端账号。稿件不会自动公开或交给 AI，原稿与个人备注保留在本机。|共同執筆にはクラウドアカウントが必要です。自動公開やAIへの自動送信はありません。原稿と非公開メモは端末に残ります。|협업에는 클라우드 계정이 필요해요. 글은 자동으로 공개되거나 AI에 전송되지 않아요. 원고와 개인 메모는 기기에 남아요.|Collaboration requires a cloud account. Nothing is automatically published or sent to AI. Your original and private notes stay on this device.
上一筆操作尚未取得回覆。先查收據，避免重複送出。|上一笔操作尚未取得回复。先查收据，避免重复送出。|直前の操作の応答がありません。重複送信を避けるため、受領記録を確認してください。|이전 작업에 대한 응답이 없어요. 중복 전송을 막기 위해 먼저 처리 기록을 확인하세요.|No reply to your last action. Check its receipt before sending again.
核對並重送原操作|核对并重送原操作|確認後、同じ操作を再送|확인 후 같은 작업 재시도|Check and retry original action
停止追蹤|停止追踪|追跡を止める|추적 중지|Stop tracking
選取最新儲存的版本。文字稿以換行分段，劇本須可完整演出。|选取最新保存的版本。文字稿以换行分段，剧本须可完整演出。|最新の保存版を選択します。文章は改行で区切り、脚本は最後まで上演できるようにしてください。|마지막으로 저장된 버전을 선택해요. 글은 줄바꿈으로 구분하며 각본은 끝까지 공연할 수 있어야 해요.|Choose the latest saved version. Each line is a paragraph. Scripts must play to the end.
搜尋檔名|搜索档名|ファイル名を検索|파일명 검색|Search filenames
預覽|预览|プレビュー|미리 보기|Preview
沒有符合的原稿。|没有符合的原稿。|該当する原稿がありません。|해당하는 원고가 없어요.|No drafts found.
邀請有效 24 小時。合作後連續 30 天沒有提案或回應，雙方將無法再存取共同稿。|邀请有效 24 小时。合作后连续 30 天没有提案或回应，双方将无法再存取共同稿。|招待の期限は24時間です。参加後、提案や応答が30日間ないと両者とも原稿を開けなくなります。|초대는 24시간 동안 유효해요. 협업 후 30일 동안 제안이나 응답이 없으면 두 사람 모두 원고를 열 수 없어요.|Invitations last 24 hours. After 30 days without suggestions or decisions, both writers lose access.
發起合作|发起合作|共同執筆を始める|협업 시작|New project
這裡還沒有合作。|这里还没有合作。|ここにはまだ共同作品がありません。|아직 협업이 없어요.|No projects here yet.
待核對|待核对|確認待ち|검토 대기|Review
跳至段落或場景|跳至段落或场景|段落や場面へ移動|문단 또는 장면으로 이동|Jump to a paragraph or scene
點選欄位即可提案。雙方同意後才會改動共同稿。|点击栏位即可提案。双方同意后才会改动共同稿。|項目を押して変更を提案。共同原稿は二人の同意後に更新されます。|항목을 눌러 수정을 제안하세요. 두 사람이 동의해야 공동 원고가 바뀌어요.|Select a field to suggest an edit. Changes need both writers’ approval.
上一節|上一节|前の節|이전 부분|Previous section
下一節|下一节|次の節|다음 부분|Next section
只會分享文字，換行統一為一個分段。|只会分享文字，换行统一为一个分段。|共有するのは文章だけです。改行を段落区切りに統一します。|글만 공유되며 줄바꿈은 문단 구분으로 통일돼요.|Only text is shared. Line endings are normalized to paragraph breaks.
只會分享舞台名、台詞、情緒、場景與選項。|只会分享舞台名、台词、情绪、场景与选项。|舞台名、台詞、感情、場面、選択肢だけを共有します。|무대 이름, 대사, 감정, 장면, 선택지만 공유해요.|Only stage names, dialogue, emotions, scenes and choices are shared.
找不到可邀請的好友。請核對私聊和邀請設定。|找不到可邀请的好友。请核对私聊和邀请设置。|招待できる友達がいません。チャットと招待の設定を確認してください。|초대할 친구가 없어요. 개인 채팅과 초대 설정을 확인하세요.|No eligible friends. Check private chat and invitation settings.
確認後，作品會存入私人雲端工作室，好友私聊只收到邀請卡。接受後對方可以另存副本。|确认后，作品会存入私人云端工作室，好友私聊只收到邀请卡。接受后对方可以另存副本。|確認後、原稿を非公開のクラウドに保存します。チャットには招待状だけが届き、参加後は相手も別名保存できます。|확인 후 원고는 비공개 클라우드에 저장돼요. 채팅에는 초대장만 전송되며 참여 후 사본을 저장할 수 있어요.|Confirm to store this draft in a private cloud room. Only an invitation goes to chat. Your friend can save a copy after joining.
不要分享個資、聯絡資料、外部連結或未取得授權的作品。|不要分享个资、联络资料、外部连结或未取得授权的作品。|個人情報、連絡先、外部リンク、許可のない作品は共有しないでください。|개인정보, 연락처, 외부 링크 또는 무단 작품은 공유하지 마세요.|Keep personal details, contacts, external links and unlicensed work out of shared drafts.
共同稿名稱|共同稿名称|共同原稿の名前|공동 원고명|Shared title
我有分享權，已核對稿件與收件人。|我有分享权，已核对稿件与收件人。|共有する権利があり、内容と宛先を確認しました。|공유할 권리가 있으며 원고와 수신자를 확인했어요.|I have permission to share and checked the draft and recipient.
送出好友邀請|送出好友邀请|友達に招待を送る|친구에게 초대 보내기|Send invitation
已合併|已合并|反映済み|반영됨|Merged
未採用|未采用|不採用|반영 안 함|Declined
原文|原文|元の文|원문|Original
提案|提案|提案|제안|Suggestion
目前沒有提案。|目前没有提案。|提案はまだありません。|아직 제안이 없어요.|No suggestions yet.
目前版本|目前版本|現在の版|현재 버전|Current version
撤回提案|撤回提案|提案を取り下げる|제안 철회|Withdraw
不採用|不采用|見送る|반영 안 함|Decline
核對並合併|核对并合并|確認して反映|검토 후 반영|Review and merge
以此重提|以此重提|これを再提案|다시 제안|Suggest again
回到原文|回到原文|原文へ|원문 보기|View passage
有效至|有效至|有効期限|만료일|Expires
最後更新|最后更新|最終更新|마지막 수정|Updated
對方接受邀請後才能讀取共同稿。|对方接受邀请后才能读取共同稿。|相手は招待を受けた後で共同原稿を読めます。|친구는 초대를 수락한 뒤에 공동 원고를 읽을 수 있어요.|Your friend can read the draft once they accept.
接受後，雙方都能查看、提案與另存。請只接受熟悉的好友邀請。|接受后，双方都能查看、提案与另存。请只接受熟悉的好友邀请。|参加すると二人とも閲覧、提案、別名保存ができます。知っている友達の招待だけを受けてください。|참여하면 두 사람 모두 글을 보고 제안하고 사본을 저장할 수 있어요. 아는 친구의 초대만 수락하세요.|Both writers can read, suggest and save a copy after joining. Only accept invitations from people you know.
拒絕|拒绝|辞退|거절|Decline
這份合作已無法存取，另存的個人副本仍然保留。|这份合作已无法存取，另存的个人副本仍然保留。|この共同作品は開けません。保存した個人用のコピーは残ります。|이 협업에 더 이상 접근할 수 없어요. 저장한 개인 사본은 유지돼요.|This project is no longer available. Personal copies are kept.
共同稿|共同稿|共同原稿|공동 원고|Draft
修改紀錄|修改纪录|変更履歴|수정 내역|History
結束合作|结束合作|共同執筆を終了|협업 종료|End project
拒絕邀請|拒绝邀请|招待を辞退|초대 거절|Decline invitation
拒絕後會清除這份邀請的雲端稿件。|拒绝后会清除这份邀请的云端稿件。|辞退すると、この招待のクラウド原稿が削除されます。|거절하면 이 초대의 클라우드 원고가 삭제돼요.|Declining deletes this invitation’s cloud draft.
這會清除雙方的共同稿、待核對提案與修改紀錄，無法復原。已另存的副本不受影響。|这会清除双方的共同稿、待核对提案与修改纪录，无法复原。已另存的副本不受影响。|共同原稿、提案、変更履歴が二人とも削除されます。元に戻せません。個人用のコピーは残ります。|두 사람의 공동 원고, 제안과 수정 내역이 영구 삭제돼요. 따로 저장한 사본은 남아요.|This permanently removes the shared draft, pending suggestions and history for both writers. Saved copies remain.
同意後會產生共同稿的新版本，這次核對會寫入修改紀錄。|同意后会产生共同稿的新版本，这次核对会写入修改纪录。|承認すると共同原稿の新版が作成され、履歴に記録されます。|승인하면 새 버전이 만들어지고 기록에 남아요.|Approval creates a new version and records this decision.
此提案會移至修改紀錄，保留目前的共同稿。|此提案会移至修改纪录，保留目前的共同稿。|提案を履歴へ移します。現在の原稿は変わりません。|제안을 기록으로 옮겨요. 현재 원고는 유지돼요.|The suggestion moves to history. The current draft stays unchanged.
共同稿有更新。請比對目前版本，再保留你的草稿。|共同稿有更新。请比对目前版本，再保留你的草稿。|共同原稿が更新されました。最新版と比較してから編集を続けてください。|공동 원고가 바뀌었어요. 현재 버전과 비교한 뒤에 계속하세요.|The draft changed. Compare the latest version before keeping your edit.
我的修改|我的修改|自分の変更|내 수정|My edit
一次修改一行，可留空。|一次修改一行，可留空。|一度に一行。空行も使えます。|한 번에 한 줄씩 수정해요. 빈 줄도 가능해요.|Change one line at a time. It can be blank.
台詞最多 600 字。|台词最多 600 字。|台詞は600字まで。|대사는 최대 600자예요.|Up to 600 characters of dialogue.
放棄修改|放弃修改|変更を破棄|수정 취소|Discard edit
比對後繼續|比对后继续|比較して続ける|비교 후 계속|Continue after comparing
送出後對方就能看到這項修改。每人最多保留 12 筆待核對提案。|送出后对方就能看到这项修改。每人最多保留 12 笔待核对提案。|送信後、相手に変更が表示されます。確認待ちの提案は一人12件までです。|보내면 상대가 수정을 볼 수 있어요. 검토 대기 중인 제안은 한 사람당 최대 12개예요.|Your friend can see this suggestion once sent. Each writer can have 12 pending suggestions.
繼續修改|继续修改|編集に戻る|계속 수정|Keep editing
送出提案|送出提案|提案を送る|제안 보내기|Send suggestion
另存目前的共同稿，不含待核對提案。原稿和已有檔案不會被改寫。|另存目前的共同稿，不含待核对提案。原稿和已有文件不会被改写。|現在の共同原稿だけを別名保存します。保留中の提案、原稿、既存ファイルは変更しません。|현재 공동 원고만 저장해요. 대기 중인 제안은 제외하며 원고와 기존 파일은 그대로 유지돼요.|Save the current shared draft without pending edits. Originals and existing files stay unchanged.
`.trim().split('\n');
const dict=new Map(rows.map(row=>{const fields=row.split('|');return [fields[0],fields];}));
export const lang=()=>globalThis.WarmthI18n?.lang()||'zh-Hant';
export function t(key) {
  const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang());
  return index>0 && dict.get(key)?.[index] || key;
}
