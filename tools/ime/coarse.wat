(module
  ;; The recognizer owns one fixed memory. [0, 4*stride) holds uint32 scores,
  ;; followed by 200 feature rows of n bytes and 7 bytes of end padding.
  ;; stride = n rounded up to 8. Tail lanes never participate in ranking.
  (import "index" "memory" (memory 1 256))
  (func (export "add") (param $n i32)
        (param $a i32) (param $b i32) (param $c i32) (param $d i32)
        (param $wa i32) (param $wb i32) (param $wc i32) (param $wd i32)
    (local $i i32) (local $dst i32)
    (local $x v128) (local $y v128) (local $z v128) (local $t v128)
    (local $ka v128) (local $kb v128) (local $kc v128) (local $kd v128)
    (local.set $ka (i16x8.splat (local.get $wa)))
    (local.set $kb (i16x8.splat (local.get $wb)))
    (local.set $kc (i16x8.splat (local.get $wc)))
    (local.set $kd (i16x8.splat (local.get $wd)))
    (loop $row
      ;; Each unsigned product <= 255^2. Widen before adding (<= 200*255^2).
      (local.set $x (i16x8.mul (v128.load8x8_u (i32.add (local.get $a) (local.get $i))) (local.get $ka)))
      (local.set $y (i16x8.mul (v128.load8x8_u (i32.add (local.get $b) (local.get $i))) (local.get $kb)))
      (local.set $z (i16x8.mul (v128.load8x8_u (i32.add (local.get $c) (local.get $i))) (local.get $kc)))
      (local.set $t (i16x8.mul (v128.load8x8_u (i32.add (local.get $d) (local.get $i))) (local.get $kd)))
      (local.set $dst (i32.shl (local.get $i) (i32.const 2)))
      (v128.store (local.get $dst)
        (i32x4.add (v128.load (local.get $dst))
          (i32x4.add
            (i32x4.add (i32x4.extend_low_i16x8_u (local.get $x)) (i32x4.extend_low_i16x8_u (local.get $y)))
            (i32x4.add (i32x4.extend_low_i16x8_u (local.get $z)) (i32x4.extend_low_i16x8_u (local.get $t))))))
      (v128.store offset=16 (local.get $dst)
        (i32x4.add (v128.load offset=16 (local.get $dst))
          (i32x4.add
            (i32x4.add (i32x4.extend_high_i16x8_u (local.get $x)) (i32x4.extend_high_i16x8_u (local.get $y)))
            (i32x4.add (i32x4.extend_high_i16x8_u (local.get $z)) (i32x4.extend_high_i16x8_u (local.get $t))))))
      (local.set $i (i32.add (local.get $i) (i32.const 8)))
      (br_if $row (i32.lt_u (local.get $i) (local.get $n))))))
