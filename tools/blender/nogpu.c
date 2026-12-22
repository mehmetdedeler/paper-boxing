/* Blender asks the graphics chip for its name at start. Without a chip the name is empty and Blender crashes in strstr.
   This helper returns "not found" for an empty name. Blender then works on the CPU only. */
#include <string.h>
static char *safe(const char *a, const char *b) {
  if (!a || !b) return 0;
  size_t n = strlen(b); for (; *a; a++) if (!strncmp(a, b, n)) return (char *)a;
  return n ? 0 : (char *)a;
}
__attribute__((used, section("__DATA,__interpose"))) static struct { const void *to, *from; } swap = { (const void *)safe, (const void *)strstr };
