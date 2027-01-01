(module
  ;; Private scratch, never imported. 0..32767 = 1024 interleaved input
  ;; points in f64 pairs. 32768..49151 = 1024 template points as [x,y,u,v]
  ;; in f32. 49152..57343 = nearest squared distance per input point.
  (memory (export "memory") 1 1)
  (func $cost (param $cap f64) (param $best f64) (result f64)
    (local $d f64)
    (local.set $d (f64.sqrt (local.get $best)))
    (select (local.get $d) (local.get $cap) (f64.lt (local.get $d) (local.get $cap))))
  (func $read (param $p i32) (result v128)
    (f64x2.splat (f64.promote_f32 (f32.load (local.get $p)))))
  (func (export "distance") (param $na i32) (param $nb i32) (param $weight f64) (param $cap f64) (result f64)
    (local $len i32) (local $i i32) (local $j i32) (local $point i32) (local $near i32)
    (local $x v128) (local $y v128) (local $u v128) (local $v v128)
    (local $dx v128) (local $dy v128) (local $dir v128) (local $pair v128)
    (local $best v128) (local $min f64) (local $a f64) (local $b f64)
    ;; Callers also check bounds before copying. The last odd point is
    ;; duplicated. It can never change the minimum and is not summed twice.
    (if (i32.or (i32.gt_u (i32.sub (local.get $na) (i32.const 1)) (i32.const 1023))
                (i32.gt_u (i32.sub (local.get $nb) (i32.const 1)) (i32.const 1023)))
        (then unreachable))
    (local.set $len (i32.shl (local.get $na) (i32.const 5)))
    (loop $clear
      (v128.store offset=49152 (local.get $i) (v128.const f64x2 1e9 1e9))
      (local.set $i (i32.add (local.get $i) (i32.const 16)))
      (br_if $clear (i32.lt_u (i32.shl (local.get $i) (i32.const 2)) (local.get $len))))
    (loop $templates
      (local.set $point (i32.add (i32.const 32768) (i32.shl (local.get $j) (i32.const 4))))
      (local.set $x (call $read (local.get $point)))
      (local.set $y (call $read (i32.add (local.get $point) (i32.const 4))))
      (local.set $u (call $read (i32.add (local.get $point) (i32.const 8))))
      (local.set $v (call $read (i32.add (local.get $point) (i32.const 12))))
      (local.set $best (v128.const f64x2 1e9 1e9))
      (local.set $i (i32.const 0))
      (loop $inputs
        (local.set $dx (f64x2.sub (v128.load (local.get $i)) (local.get $x)))
        (local.set $dy (f64x2.sub (v128.load offset=16 (local.get $i)) (local.get $y)))
        (local.set $dir
          (f64x2.sub
            (f64x2.sub (v128.const f64x2 1 1)
              (f64x2.mul (v128.load offset=32 (local.get $i)) (local.get $u)))
            (f64x2.mul (v128.load offset=48 (local.get $i)) (local.get $v))))
        (local.set $pair
          (f64x2.add
            (f64x2.add (f64x2.mul (local.get $dx) (local.get $dx))
                       (f64x2.mul (local.get $dy) (local.get $dy)))
            (f64x2.mul (f64x2.splat (local.get $weight)) (local.get $dir))))
        (local.set $best (f64x2.pmin (local.get $best) (local.get $pair)))
        (local.set $near (i32.shr_u (local.get $i) (i32.const 2)))
        (v128.store offset=49152 (local.get $near)
          (f64x2.pmin (v128.load offset=49152 (local.get $near)) (local.get $pair)))
        (local.set $i (i32.add (local.get $i) (i32.const 64)))
        (br_if $inputs (i32.lt_u (local.get $i) (local.get $len))))
      ;; The scalar path stores template minima in Float32Array. Rounding
      ;; to nearest commutes with min on the finite distances used here.
      (local.set $min (f64.min (f64x2.extract_lane 0 (local.get $best)) (f64x2.extract_lane 1 (local.get $best))))
      (local.set $b (f64.add (local.get $b) (call $cost (local.get $cap) (f64.promote_f32 (f32.demote_f64 (local.get $min))))))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br_if $templates (i32.lt_u (local.get $j) (local.get $nb))))
    (local.set $i (i32.const 0))
    (loop $sum
      (local.set $a (f64.add (local.get $a)
        (call $cost (local.get $cap) (f64.load offset=49152 (i32.shl (local.get $i) (i32.const 3))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $sum (i32.lt_u (local.get $i) (local.get $na))))
    (f64.mul (f64.const 0.5)
      (f64.add (f64.div (local.get $a) (f64.convert_i32_u (local.get $na)))
               (f64.div (local.get $b) (f64.convert_i32_u (local.get $nb)))))))
