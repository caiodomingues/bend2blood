// The parts of the documented API that Bend's own tests leave out.

// The String in capitals, which another String before it must not disturb.
static Term upper_run(Env e, Term* f, IoWork* w) {
  u64 n = 0, m = 0;
  char* a = io_cstr(e, f[0], &n);
  char* b = io_cstr(e, f[1], &m);
  for (u64 i = 0; i < n; i += 1) {
    if (a[i] >= 'a' && a[i] <= 'z') a[i] -= 32;
  }
  Term r = io_tup(e, io_str(e, a, n), io_str(e, b, m));
  free(a);
  free(b);
  return r;
}

static Term bad_utf8_run(Env e, Term* f, IoWork* w) {
  return io_str(e, "a\xff\xe2\x82z\xf0\x9f\x98\x80", 9);
}

// What waits keeps the String that it made before.
static Term nap_done(Env e, IoWork* w) {
  bool late = io_tick() >= w->size;
  return late ? io_done(e, (Term)w->made) : io_fail(e, 1, "woke too soon");
}

static Term nap_run(Env e, Term* f, IoWork* w) {
  w->made = (intptr_t)f[1];
  w->size = io_tick() + f[0] * 1000000ull;
  return io_wait_on(w, 0, 0, w->size, nap_done);
}

static void add_call(IoWork* w) {
  u64 sum = 0;
  for (u64 i = 0; i < w->size; i += 1) sum += (u8)w->data[i];
  w->size = sum;
}

static Term add_pack(Env e, IoWork* w) {
  free(w->data);
  return w->size > 1000 ? io_fail(e, EINVAL, NULL) : io_done(e, w->size);
}

static Term add_run(Env e, Term* f, IoWork* w) {
  w->data = io_cstr(e, f[0], &w->size);
  return io_work(w, add_call, add_pack);
}

static Term shape_run(Env e, Term* f, IoWork* w) {
  switch (f[0]) {
    case 0: return term_pak(CID(Dot), 0);
    case 1: return term_pak(CID(Circle), f32_rewrap(1.5f));
    default: return io_node(e, CID(Rect), f32_rewrap(2.0f), f32_rewrap(-4.0f));
  }
}

static Term minus_run(Env e, Term* f, IoWork* w) {
  int n = (int)f[0];
  return io_tup(e, -n, -n);
}

static Term none_run(Env e, Term* f, IoWork* w) {
  return io_hand(open("/no/such/file", O_RDONLY));
}

static void __attribute__((constructor)) use(void) {
  io_eff(CID(upper), upper_run);
  io_eff(CID(bad_utf8), bad_utf8_run);
  io_eff(CID(nap), nap_run);
  io_eff(CID(add), add_run);
  io_eff(CID(shape), shape_run);
  io_eff(CID(minus), minus_run);
  io_eff(CID(none), none_run);
}
