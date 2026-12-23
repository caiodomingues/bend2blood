#include <unistd.h>

// Names that look like those of Bend's runtime but are free.
enum { TAG_OPEN = 1 };
static u32 heap_pushed;
static void heap_push(u32 x) { heap_pushed += x + TAG_OPEN; }

static Term done(Env e, IoWork* w) { return term_pak(CID(Unit), 0); }

static Term nap_run(Env e, Term* f, IoWork* w) {
  heap_push(1);
  return io_wait_on(w, 0, 0, io_until(f[0]), done);
}

static Term block_run(Env e, Term* f, IoWork* w) {
  usleep((u32)f[0] * 1000);
  return term_pak(CID(Unit), 0);
}

// Reads Strings that this effect made itself, one with an argument inside.
static Term twice_run(Env e, Term* f, IoWork* w) {
  u64 n = 0, m = 0;
  char* a = io_cstr(e, io_node(e, CID(SCon), 'x', f[0]), &n);
  char* b = io_cstr(e, io_str(e, "made", 4), &m);
  a = io_mem(realloc(a, n + m + 1));
  memcpy(a + n, b, m + 1);
  Term r = io_str(e, a, n + m);
  free(a);
  free(b);
  return r;
}

// Holds what it consumed for longer than the program runs.
static Term keep_done(Env e, IoWork* w) { return io_str(e, w->data, w->size); }

static Term keep_run(Env e, Term* f, IoWork* w) {
  w->data = io_cstr(e, f[0], &w->size);
  return io_wait_on(w, 0, 0, io_until(60000), keep_done);
}

static void say_call(IoWork* w) {
  printf("from a helper\n");
  sleep(60);
}

static Term say_run(Env e, Term* f, IoWork* w) { return io_work(w, say_call, done); }

static void __attribute__((constructor)) use(void) {
  io_eff(CID(nap), nap_run);
  io_eff(CID(block), block_run);
  io_eff(CID(twice), twice_run);
  io_eff(CID(keep), keep_run);
  io_eff(CID(say), say_run);
}
