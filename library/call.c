// Lets another program call Bend code. Bend recurses as deep as its data, so a
// call gets a large stack of its own, and a stop comes back here as a message.
// It stays on the thread of the caller: Blood's allocator loses the memory that
// other threads leave behind.

#include <setjmp.h>
#include <stdint.h>
#include <string.h>
#include <sys/mman.h>

#ifndef MAP_NORESERVE
#define MAP_NORESERVE 0
#endif

// At least a page on every system.
#define GUARD 65536

struct call {
    uint8_t *text;
    size_t room;
    int64_t length;
    jmp_buf back;
};
static _Thread_local struct call *current;

// Calls f(x) with the stack pointer at top.
__attribute__((naked, noinline)) static void call_on(void (*f)(void *), void *x, void *top) {
#if defined(__aarch64__)
    __asm__("stp x29, x30, [sp, #-16]!\n"
            "mov x29, sp\n"
            "mov sp, x2\n"
            "mov x8, x0\n"
            "mov x0, x1\n"
            "blr x8\n"
            "mov sp, x29\n"
            "ldp x29, x30, [sp], #16\n"
            "ret\n");
#elif defined(__x86_64__)
    __asm__("pushq %rbp\n"
            "movq %rsp, %rbp\n"
            "movq %rdx, %rsp\n"
            "movq %rdi, %rax\n"
            "movq %rsi, %rdi\n"
            "callq *%rax\n"
            "movq %rbp, %rsp\n"
            "popq %rbp\n"
            "retq\n");
#else
#error "bend2blood libraries need arm64 or x86-64"
#endif
}

void bend_leave(const uint8_t *text, size_t n) {
    struct call *c = current;
    if (n > c->room) n = c->room;
    memcpy(c->text, text, n);
    c->length = (int64_t)n;
    _longjmp(c->back, 1);
}

// Answers the length of the message if f stopped, 0 if it did not, and -1 if
// there is no room for the stack. The system commits only the pages used.

int64_t bend_call(void (*f)(void *), void *x, uint8_t *text, size_t room, uint64_t size) {
    struct call c = {.text = text, .room = room, .length = 0};
    uint8_t *stack = mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANON | MAP_NORESERVE, -1, 0);
    if (stack == MAP_FAILED) return -1;
    if (mprotect(stack, GUARD, PROT_NONE) != 0) {
        munmap(stack, size);
        return -1;
    }
    current = &c;
    if (_setjmp(c.back) == 0) call_on(f, x, stack + size);
    munmap(stack, size);
    return c.length;
}
