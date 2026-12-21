// Unity 2022.3+ desktop receiver. Attach to the same character in its rest
// pose, assign a Humanoid Animator, then call Connect(code) from a local UI.
using System;
using System.Collections.Generic;
using System.IO;
using System.Net.WebSockets;
using System.Text;
using System.Threading;
using UnityEngine;

[DisallowMultipleComponent]
public class OCAvatarReceiver : MonoBehaviour {
    public Animator target;
    public string endpoint = "ws://127.0.0.1:39541";
    public float positionScale = 1f;
    [Range(0f,1f)] public float strength = 1f;
    public bool useHumanoid = true;
    [Serializable] public class Alias { public string expression; public string meshShape; }
    public Alias[] aliases = Array.Empty<Alias>();
    [Serializable] class Hello { public string type="hello"; public int version=1; public string role="viewer"; public string token; }
    [Serializable] class Joint { public string name; public float[] delta; public float[] offset; }
    [Serializable] class Shape { public string name; public float weight; }
    [Serializable] class Pose { public string type; public int version; public Joint[] bones; public Shape[] expressions; }
    struct Rest {public Transform bone; public Quaternion rotation; public Vector3 position;}
    struct Blend {public SkinnedMeshRenderer mesh; public int index; public float rest;}

    readonly Dictionary<string,Rest> rest = new Dictionary<string,Rest>(StringComparer.OrdinalIgnoreCase);
    readonly Dictionary<string,List<Blend>> shapes = new Dictionary<string,List<Blend>>(StringComparer.OrdinalIgnoreCase);
    readonly HashSet<Transform> driven = new HashSet<Transform>();
    readonly HashSet<string> changed = new HashSet<string>();
    CancellationTokenSource cancellation;
    ClientWebSocket socket;
    string latest;
    Pose applied;
    float last;
    bool live;

    void Awake() {
        if (!target) target = GetComponent<Animator>();
        foreach (var node in GetComponentsInChildren<Transform>(true))
            if (node != transform) Bind(node.name,node);
        if (useHumanoid && target && target.isHuman) {
            foreach (HumanBodyBones id in Enum.GetValues(typeof(HumanBodyBones))) {
                if (id == HumanBodyBones.LastBone) continue;
                var bone = target.GetBoneTransform(id);
                if (bone) Bind(id.ToString().Replace("ThumbProximal","ThumbMetacarpal").Replace("ThumbIntermediate","ThumbProximal"),bone);
            }
        }
        foreach (var skin in GetComponentsInChildren<SkinnedMeshRenderer>(true)) {
            var mesh = skin.sharedMesh;
            if (!mesh) continue;
            for (int i=0; i<mesh.blendShapeCount; i++) {
                var key=mesh.GetBlendShapeName(i);
                if(!shapes.ContainsKey(key)) shapes[key]=new List<Blend>();
                shapes[key].Add(new Blend{mesh=skin,index=i,rest=skin.GetBlendShapeWeight(i)});
            }
        }
        foreach(var alias in aliases)
            if(!string.IsNullOrEmpty(alias.expression) && !string.IsNullOrEmpty(alias.meshShape)
               && shapes.TryGetValue(alias.meshShape,out var values)) shapes[alias.expression]=values;
    }

    void Bind(string key,Transform bone) {
        rest[key]=new Rest{bone=bone,position=bone.localPosition,rotation=bone.localRotation};
    }

    public async void Connect(string code) {
        Disconnect();
        if (!Uri.TryCreate(endpoint,UriKind.Absolute,out var url) ||
            !(url.Scheme=="wss" || (url.Scheme=="ws" && url.IsLoopback)) ||
            url.UserInfo.Length>0 || url.Query.Length>0 || url.Fragment.Length>0 || string.IsNullOrEmpty(code)) {
            Debug.LogWarning("OC Studio 連線網址或本次連線碼無效。");
            return;
        }
        var cancel = cancellation = new CancellationTokenSource();
        var token=cancel.Token;
        var ws = socket = new ClientWebSocket();
        try {
            await ws.ConnectAsync(url,token);
            var bytes=Encoding.UTF8.GetBytes(JsonUtility.ToJson(new Hello{token=code}));
            await ws.SendAsync(new ArraySegment<byte>(bytes),WebSocketMessageType.Text,true,token);
            bool ready=false;
            var buffer=new byte[262144];
            while (ws.State==WebSocketState.Open && !token.IsCancellationRequested) {
                int used=0;
                WebSocketReceiveResult received;
                do {
                    if(used>=buffer.Length) throw new InvalidDataException();
                    received=await ws.ReceiveAsync(new ArraySegment<byte>(buffer,used,buffer.Length-used),token);
                    if(received.MessageType==WebSocketMessageType.Close) return;
                    used+=received.Count;
                } while(!received.EndOfMessage);
                if(token.IsCancellationRequested) return;
                var json=Encoding.UTF8.GetString(buffer,0,used);
                if(!ready){
                    var reply=JsonUtility.FromJson<Pose>(json);
                    if(reply.type!="ready"||reply.version!=1)throw new InvalidDataException();
                    ready=true;
                } else latest=json;
            }
        } catch(Exception e) {
            if(!token.IsCancellationRequested)Debug.LogWarning("OC Studio 接收中斷 · "+e.GetType().Name);
        } finally {
            if(socket==ws)Disconnect();
        }
    }

    void LateUpdate() {
        if(latest!=null) {
            string json=latest;
            latest=null;
            Pose packet;
            try { packet=JsonUtility.FromJson<Pose>(json); }
            catch(ArgumentException) { Restore();return; }
            if(packet==null||packet.version!=1||packet.type!="avatar"||
                packet.bones==null||packet.expressions==null){Restore();return;}
            applied=packet;
            last=Time.unscaledTime;
            live=true;
        }
        if(!live)return;
        if(Time.unscaledTime-last>.55f){Restore();return;}
        // Animator can run several times between two network messages.
        // Reapply the latest pose after it, always relative to the bind pose.
        foreach(var b in applied.bones) {
            if(b==null||string.IsNullOrEmpty(b.name)||!rest.TryGetValue(b.name,out var item) || !item.bone || b.delta==null || b.delta.Length!=4)continue;
            driven.Add(item.bone);
            var q=b.delta;
            var rotation=new Quaternion(-q[0],-q[1],q[2],q[3]).normalized;
            item.bone.localRotation=item.rotation*Quaternion.Slerp(Quaternion.identity,rotation,strength);
            var d=b.offset;
            if(d!=null && d.Length==3)
              item.bone.localPosition=item.position+Vector3.ClampMagnitude(new Vector3(d[0],d[1],-d[2])*positionScale,1f)*strength;
        }
        foreach(var s in applied.expressions) {
            if(s==null||string.IsNullOrEmpty(s.name)||!shapes.TryGetValue(s.name,out var values))continue;
            changed.Add(s.name);
            foreach(var b in values)if(b.mesh)
                b.mesh.SetBlendShapeWeight(b.index,Mathf.Lerp(b.rest,100f*Mathf.Clamp01(s.weight),strength));
        }
    }

    void Restore() {
        applied=null;
        if(!live)return;
        live=false;
        foreach(var item in rest.Values) if(item.bone && driven.Contains(item.bone)) {
            item.bone.localRotation=item.rotation; item.bone.localPosition=item.position;
        }
        foreach(var key in changed)
            foreach(var b in shapes[key])if(b.mesh)b.mesh.SetBlendShapeWeight(b.index,b.rest);
        driven.Clear();changed.Clear();
    }
    public void Disconnect(){
        cancellation?.Cancel(); cancellation?.Dispose(); cancellation=null;
        socket?.Dispose(); socket=null; latest=null; Restore();
    }
    void OnDisable(){Disconnect();}
}
