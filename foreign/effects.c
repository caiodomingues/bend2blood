// What Bend's guide/EFFECTS.md documents for effects written in C, over the
// values of rt/heap.blood. The compiler replaces CID(name) here and in the
// effects, which follow this text in one file, and defines BEND_CTORS and
// BEND_EFFECTS above it.
//
// C reads lists through a callback and never writes to the heap: the nodes an
// effect makes, and the values it consumed, are a list that rt/foreign.blood
// goes through afterwards.

#ifndef _GNU_SOURCE
#define _GNU_SOURCE
#endif

#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
#include <math.h>
#include <netinet/in.h>
#include <poll.h>
#include <pthread.h>
#include <sched.h>
#include <signal.h>
#include <stdatomic.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/select.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

typedef uint64_t u64;
typedef uint32_t u32;
typedef uint16_t u16;
typedef uint8_t u8;
typedef float f32;
typedef u64 Term;

typedef struct {
    int unused;
} Env;
typedef struct IoWork IoWork;
typedef Term (*Effect)(Env e, Term *f, IoWork *w);
typedef void (*IoCall)(IoWork *w);
typedef Term (*IoPack)(Env e, IoWork *w);

// A node to build in the heap, or with no fields a value to drop. text: a
// String instead, of a bytes.
struct bend_made {
    u32 tag;
    u32 fields;
    Term a;
    Term b;
    char *text;
};

struct IoWork {
    intptr_t hand;
    intptr_t made;
    u32 word;
    u64 size;
    char *data;
    char *text;
    u32 code;
    IoCall call;
    IoPack pack;
    u64 time;
    short evts;
    IoWork *next;
    struct bend_made *list;
    u64 count;
    u64 room;
};

// One row per constructor and effect of the program, in the order of their ids.
struct bend_ctor {
    u32 tag;
    u32 fields;
    bool packed;
};
static const struct bend_ctor bend_ctors[] = {BEND_CTORS};
static Effect bend_effects[BEND_EFFECTS];

// The numbers of rt/heap.blood and rt/ops.blood.
#define BEND_NODE (1ull << 62)
#define BEND_PACKED (1ull << 29)
// A word past every value: a place in the list of the running effect.
#define BEND_MADE (1ull << 63)

#define IO_PARK (3ull << 62)
// What the runtime holds for a descriptor below 0. No open one has this number.
#define BEND_NO_FD 0x7FFFFFFFull

// Copies the first fields of a list's nodes: room for as many as fit, after
// their number. Answers what follows them.
typedef Term (*bend_items)(void *context, Term list, u64 *into, size_t words);
static bend_items bend_read;
static void *bend_context;
static IoWork *bend_now;

#define io_hand(v) bend_hand((u64)(v))
#define io_hand_v(t) ((t) == BEND_NO_FD ? ~0ull : (u64)(t))

static __attribute__((unused)) Term bend_hand(u64 v) { return (int64_t)v < 0 ? BEND_NO_FD : v; }

// A negative int that C widened is meant as a U32.
static Term bend_word(Term x) { return x >> 32 == 0xFFFFFFFF ? (u32)x : x; }

static __attribute__((unused, cold, noreturn)) void err_fail(const char *message) {
    fflush(stdout);
    fprintf(stderr, "bend: %s\n", message);
    _exit(1);
}

static __attribute__((unused)) void *io_mem(void *mem) {
    if (mem == NULL) err_fail("host allocation failed");
    return mem;
}

static __attribute__((unused)) void io_eff(u32 id, Effect run) {
    if (id >= BEND_EFFECTS) err_fail("io_eff got the id of something that is not an effect");
    if (bend_effects[id] != NULL) err_fail("two effects register one request");
    bend_effects[id] = run;
}

static __attribute__((unused)) u64 io_tick(void) {
    struct timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);
    return (u64)now.tv_sec * 1000000000ull + (u64)now.tv_nsec;
}

static __attribute__((unused)) u64 io_sys_end(IoWork *w, ssize_t n) {
    w->code = n < 0 ? (u32)errno : 0;
    return n < 0 ? 0 : (u64)n;
}

static void bend_short_write(void) {
    if (errno == EPIPE) {
        signal(SIGPIPE, SIG_DFL);
        raise(SIGPIPE);
    }
    err_fail("a short write on a standard stream");
}

static __attribute__((unused)) void io_out(FILE *h, const char *data, u64 size) {
    if (fwrite(data, 1, size, h) != size) bend_short_write();
}

static __attribute__((unused)) void io_sync(void) {
    if (fflush(stdout) != 0) bend_short_write();
}

// Values
// ------

static Term bend_add(struct bend_made x) {
    IoWork *w = bend_now;
    if (w->count == w->room) {
        w->room = w->room == 0 ? 16 : w->room * 2;
        w->list = io_mem(realloc(w->list, w->room * sizeof x));
    }
    w->list[w->count] = x;
    w->count += 1;
    return BEND_MADE | (w->count - 1);
}

static Term bend_ctor(u32 id, u32 fields, Term a, Term b) {
    struct bend_ctor c = bend_ctors[id];
    if (c.fields == 0) return c.tag;
    if (c.fields != fields) err_fail("an effect built a constructor with the wrong number of fields");
    if (c.packed) return (BEND_PACKED | c.tag) << 32 | (u32)a;
    return bend_add((struct bend_made){.tag = c.tag, .fields = fields, .a = bend_word(a), .b = bend_word(b)});
}

#define term_pak(id, x) bend_ctor(id, 1, x, 0)
#define io_box(e, id, x) ((void)(e), bend_ctor(id, 1, x, 0))
#define io_node(e, id, a, b) ((void)(e), bend_ctor(id, 2, a, b))
#define io_tup(e, a, b) io_node(e, CID(Tuple), a, b)
#define io_done(e, x) io_box(e, CID(Done), x)
#define io_fail(e, code, text) io_box(e, CID(Fail), io_err(e, code, text))
#define io_res(e, w, x) ((w)->code ? io_fail(e, (w)->code, NULL) : io_done(e, x))

static __attribute__((unused)) Term io_str(Env e, const char *data, u64 size) {
    (void)e;
    if (size == 0) return bend_ctors[CID(SNil)].tag;
    char *text = io_mem(malloc(size));
    memcpy(text, data, size);
    return bend_add((struct bend_made){.a = size, .text = text});
}

static __attribute__((unused)) Term io_list(Env e, const char *data, u64 size) {
    Term out = term_pak(CID(Nil), 0);
    for (u64 i = size; i > 0; i -= 1) out = io_node(e, CID(Con), (u8)data[i - 1], out);
    return out;
}

static __attribute__((unused)) Term io_err(Env e, u32 code, const char *text) {
    const char *s = text != NULL ? text : strerror((int)code);
    return io_tup(e, code, io_str(e, s, strlen(s)));
}

static __attribute__((unused)) Term f32_rewrap(f32 x) {
    u32 bits;
    memcpy(&bits, &x, sizeof bits);
    return bits;
}

static __attribute__((unused)) f32 f32_unbox(Term x) {
    u32 bits = (u32)x;
    f32 out;
    memcpy(&out, &bits, sizeof out);
    return out;
}

static u64 bend_utf8(char *out, u64 c) {
    if (c > 0x10FFFF || (c >= 0xD800 && c <= 0xDFFF)) c = 0xFFFD;
    if (c < 0x80) {
        out[0] = (char)c;
        return 1;
    }
    u64 size = c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
    for (u64 i = size - 1; i > 0; i -= 1) {
        out[i] = (char)(0x80 | (c & 0x3F));
        c >>= 6;
    }
    out[0] = (char)((0xF00 >> size) | c);
    return size;
}

struct bend_bytes {
    char *data;
    u64 size;
    u64 room;
};

static void bend_reserve(struct bend_bytes *out, u64 more) {
    if (out->size + more <= out->room) return;
    out->room = (out->size + more) * 2;
    out->data = io_mem(realloc(out->data, out->room));
}

// A String as UTF-8, or a List as bytes: NULL if one is past 255. Consumes it.
static __attribute__((unused)) char *io_cbuf(Env e, Term s, u64 *size, u32 id) {
    (void)e;
    bool text = id == CID(SCon);
    bool fits = true;
    struct bend_bytes out = {0};
    bend_reserve(&out, 32);
    if (s >= BEND_NODE) bend_add((struct bend_made){.a = s});
    while (s >= BEND_NODE) {
        u64 items[65];
        if (s >= BEND_MADE) {
            struct bend_made x = bend_now->list[s & ~BEND_MADE];
            if (x.text != NULL) {
                bend_reserve(&out, x.a);
                memcpy(out.data + out.size, x.text, x.a);
                out.size += x.a;
                break;
            }
            items[0] = 1;
            items[1] = x.a;
            s = x.b;
        } else {
            s = bend_read(bend_context, s, items, 65);
        }
        bend_reserve(&out, items[0] * 4);
        for (u64 i = 1; i <= items[0]; i += 1) {
            if (text) {
                out.size += bend_utf8(out.data + out.size, items[i]);
            } else {
                fits = fits && items[i] <= 255;
                out.data[out.size] = (char)items[i];
                out.size += 1;
            }
        }
    }
    bend_reserve(&out, 1);
    out.data[out.size] = 0;
    *size = out.size;
    if (fits) return out.data;
    free(out.data);
    return NULL;
}

#define io_cstr(e, s, size) io_cbuf(e, s, size, CID(SCon))
#define io_nul(s, size) (strlen(s) != (size))

// The address of a dotted IPv4 host, or -1. Some systems read a part with a
// leading zero as octal, so those are refused.
static __attribute__((unused)) int io_sys_addr(const char *host, u32 port, struct sockaddr_in *at) {
    *at = (struct sockaddr_in){.sin_family = AF_INET, .sin_port = htons((uint16_t)port)};
    for (const char *p = host; *p != 0; p += 1) {
        if ((p == host || p[-1] == '.') && *p == '0' && p[1] >= '0' && p[1] <= '9') return -1;
    }
    return port > 65535 || inet_pton(AF_INET, host, &at->sin_addr) != 1 ? -1 : 0;
}

// Waiting
// -------

static __attribute__((unused)) Term io_wait_on(IoWork *w, int fd, short evts, u64 time, IoPack more) {
    w->word = (u32)fd;
    w->evts = evts;
    w->time = time;
    w->pack = more;
    w->call = NULL;
    return IO_PARK;
}

#define io_until(ms) (io_tick() + (u64)(ms) * 1000000ull)
#define io_again(w) ((w)->code == EAGAIN && ((w)->time == 0 || io_tick() < (w)->time))
#define io_poll_end(e, w, rest, x) \
    ((w)->code == EAGAIN ? io_box(e, CID(Wait), rest) : (w)->time ? io_box(e, CID(Ready), x) : (x))

#define BEND_HELPERS 64

static pthread_mutex_t bend_gate = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t bend_bell = PTHREAD_COND_INITIALIZER;
static IoWork *bend_jobs;
static IoWork **bend_jobs_end = &bend_jobs;
static u64 bend_busy;
static u64 bend_threads;
static int bend_wake[2] = {-1, -1};

static void *bend_help(void *unused) {
    (void)unused;
    for (;;) {
        pthread_mutex_lock(&bend_gate);
        while (bend_jobs == NULL) pthread_cond_wait(&bend_bell, &bend_gate);
        IoWork *w = bend_jobs;
        bend_jobs = w->next;
        if (bend_jobs == NULL) bend_jobs_end = &bend_jobs;
        pthread_mutex_unlock(&bend_gate);
        w->call(w);
        while (write(bend_wake[1], &w, sizeof w) != sizeof w) {
        }
    }
    return NULL;
}

static __attribute__((unused)) Term io_work(IoWork *w, IoCall call, IoPack pack) {
    if (bend_wake[0] < 0 && (pipe(bend_wake) != 0 || fcntl(bend_wake[0], F_SETFL, O_NONBLOCK) != 0
        || fcntl(bend_wake[0], F_SETFD, FD_CLOEXEC) != 0 || fcntl(bend_wake[1], F_SETFD, FD_CLOEXEC) != 0)) {
        err_fail("the event loop failed to open");
    }
    w->call = call;
    w->pack = pack;
    w->next = NULL;
    bend_busy += 1;
    if (bend_busy > bend_threads && bend_threads < BEND_HELPERS) {
        pthread_t id;
        if (pthread_create(&id, NULL, bend_help, NULL) != 0) err_fail("pthread_create");
        pthread_detach(id);
        bend_threads += 1;
    }
    pthread_mutex_lock(&bend_gate);
    *bend_jobs_end = w;
    bend_jobs_end = &w->next;
    pthread_cond_signal(&bend_bell);
    pthread_mutex_unlock(&bend_gate);
    return IO_PARK;
}

// For rt/foreign.blood
// --------------------

// `state`: 0 for the answer `word` with `made` things to go through, 1 to wait
// for `fd` or `wait` more nanoseconds, 2 to wait for a helper.
struct bend_reply {
    u64 state;
    u64 word;
    u64 work;
    u64 made;
    u64 wait;
    int32_t fd;
    int32_t events;
};

static void bend_answer(IoWork *w, Term x, struct bend_reply *reply) {
    if (fflush(stdout) != 0) bend_short_write();
    bend_now = NULL;
    *reply = (struct bend_reply){.word = bend_word(x), .work = (u64)(uintptr_t)w, .made = w->count, .wait = ~0ull, .fd = -1};
    if (x != IO_PARK) return;
    reply->state = w->call != NULL ? 2 : 1;
    if (w->call != NULL) return;
    if (w->evts != 0) {
        reply->fd = (int32_t)w->word;
        reply->events = (w->evts & POLLIN ? 1 : 0) | (w->evts & POLLOUT ? 2 : 0);
    }
    u64 now = io_tick();
    if (w->time != 0) reply->wait = w->time > now ? w->time - now : 0;
}

void bend_effect_run(u64 id, bend_items read, void *context, Term *args, size_t count, struct bend_reply *reply) {
    (void)count;
    if (bend_effects[id] == NULL) err_fail("an alien request");
    bend_read = read;
    bend_context = context;
    bend_now = io_mem(calloc(1, sizeof(IoWork)));
    IoWork *w = bend_now;
    signal(SIGPIPE, SIG_IGN);
    bend_answer(w, bend_effects[id]((Env){0}, args, w), reply);
}

void bend_effect_resume(u64 work, bend_items read, void *context, struct bend_reply *reply) {
    bend_read = read;
    bend_context = context;
    IoWork *w = (IoWork *)(uintptr_t)work;
    bend_now = w;
    w->call = NULL;
    bend_answer(w, w->pack((Env){0}, w), reply);
}

// Four words for each thing in the list: tag, fields, a, b. A String has the
// tag ~0.
void bend_effect_made(u64 work, u64 *into, size_t words) {
    IoWork *w = (IoWork *)(uintptr_t)work;
    for (size_t i = 0; i * 4 < words; i += 1) {
        struct bend_made x = w->list[i];
        into[i * 4] = x.text != NULL ? ~0ull : x.tag;
        into[i * 4 + 1] = x.fields;
        into[i * 4 + 2] = x.a;
        into[i * 4 + 3] = x.b;
    }
}

void bend_effect_text(u64 work, u64 i, char *into, size_t size) {
    IoWork *w = (IoWork *)(uintptr_t)work;
    memcpy(into, w->list[i].text, size);
}

void bend_effect_free(u64 work) {
    IoWork *w = (IoWork *)(uintptr_t)work;
    for (u64 i = 0; i < w->count; i += 1) free(w->list[i].text);
    free(w->list);
    free(w);
}

// Writes what the C code has printed, or with all, what any open file still holds.
void bend_effect_flush(int32_t all) {
    if (fflush(stdout) != 0) bend_short_write();
    if (all) fflush(NULL);
}

// The descriptor to watch while a helper works.
int32_t bend_effect_wake(void) { return bend_wake[0]; }

// An effect whose helper is done, or 0.
u64 bend_effect_helped(void) {
    IoWork *w;
    ssize_t n;
    do {
        n = read(bend_wake[0], &w, sizeof w);
    } while (n < 0 && errno == EINTR);
    if (n != sizeof w) return 0;
    bend_busy -= 1;
    return (u64)(uintptr_t)w;
}
