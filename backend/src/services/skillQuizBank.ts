import { randomInt } from 'node:crypto';

export interface QuizBankQuestion {
  id: string;
  topic: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const QUIZ_QUESTIONS_PER_ATTEMPT = 6;
export const QUIZ_DURATION_SECONDS = 360; // 6 minutes strict server limit
export const QUIZ_PASS_THRESHOLD = 70; // requires >= 5 / 6 (83%) or >= 70%
export const QUIZ_MAX_VIOLATIONS = 3;
export const QUIZ_COOLDOWN_MINUTES = 15;

/** Fisher-Yates shuffle using crypto.randomInt so option order cannot be guessed. */
function cryptoShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function q(
  id: string,
  topic: string,
  prompt: string,
  correct: string,
  distractors: [string, string, string],
  explanation: string,
): QuizBankQuestion {
  return {
    id,
    topic,
    prompt,
    options: [correct, ...distractors],
    correctIndex: 0,
    explanation,
  };
}

/** Skill-specific question packs keyed by lowercased skill name substring / exact name. */
const SKILL_SPECIFIC_BANKS: Array<{ match: (name: string) => boolean; questions: QuizBankQuestion[] }> = [
  {
    match: (n) => n === 'c++' || n.includes('c++'),
    questions: [
      q(
        'cpp-raii',
        'Memory & RAII',
        'Why should a C++ polymorphic base class almost always declare a virtual destructor?',
        'So deleting a derived object through a base pointer invokes the derived destructor before freeing memory',
        [
          'So the compiler disables copy constructors automatically',
          'So heap allocations bypass the vtable lookup at runtime',
          'Because virtual functions cannot compile without virtual constructors too',
        ],
        'Without a virtual destructor, delete basePtr causes undefined behavior and skips derived resource cleanup.',
      ),
      q(
        'cpp-vec-list',
        'STL Containers',
        'Why does std::vector typically outperform std::list for iteration and frequent searches even when elements are small?',
        'Contiguous memory storage improves CPU cache locality and avoids per-node pointer indirection',
        [
          'std::vector allocates every element on the stack regardless of size',
          'std::list is synchronized with an internal mutex on every read',
          'std::vector uses O(1) binary search automatically on unsorted elements',
        ],
        'Contiguous arrays fit cleanly in CPU cache lines, beating linked-list pointer chasing.',
      ),
      q(
        'cpp-smart-ptr',
        'Smart Pointers',
        'Which C++ smart pointer expresses exclusive ownership with minimal overhead and cannot be copied?',
        'std::unique_ptr',
        ['std::shared_ptr', 'std::weak_ptr', 'std::auto_ref'],
        'std::unique_ptr enforces single ownership (movable only) with zero reference-counting overhead.',
      ),
      q(
        'cpp-const-ref',
        'Parameters & Performance',
        'When passing a large read-only object (like std::vector<std::string>) to a C++ function, what signature avoids copying while guaranteeing immutability?',
        'const std::vector<std::string>& items',
        [
          'std::vector<std::string> items',
          'std::vector<std::string>&& items',
          'volatile std::vector<std::string>* items',
        ],
        'Pass-by-const-reference passes an address with zero copy and enforces read-only safety at compile time.',
      ),
      q(
        'cpp-move',
        'Move Semantics',
        'What does std::move(x) actually do at runtime in modern C++?',
        'It casts x to an rvalue reference so a move constructor or move assignment can steal its resources',
        [
          'It immediately zeroes out x memory in hardware RAM',
          'It spawns an asynchronous copy thread before returning',
          'It allocates a new object on the heap and deletes the original',
        ],
        'std::move is a static_cast<T&&> enabling resource transfer rather than performing memory movement itself.',
      ),
      q(
        'cpp-map',
        'Complexity',
        'What is the lookup time complexity of std::unordered_map vs std::map on average?',
        'O(1) average for std::unordered_map vs O(log n) for std::map',
        [
          'O(log n) for std::unordered_map vs O(1) for std::map',
          'O(n) for std::unordered_map vs O(log n) for std::map',
          'Both guarantee strict O(1) worst-case lookup with zero collisions',
        ],
        'unordered_map uses hash buckets (O(1) average), whereas std::map uses a balanced red-black tree (O(log n)).',
      ),
    ],
  },
  {
    match: (n) => n === 'java' || n.startsWith('java '),
    questions: [
      q(
        'java-equals-hash',
        'Collections Contract',
        'If you override equals() on a Java class used as a HashMap key, what happens if you forget to override hashCode()?',
        'Two logically equal instances may produce different hashes and fail lookups inside HashMap/HashSet',
        [
          'The JVM refuses to compile the class unless Comparable is implemented',
          'Garbage collection pins the objects permanently in PermGen/Metaspace',
          'HashMap automatically falls back to binary search over fields',
        ],
        'Equal objects must return identical hashCode() values so hash-based collections find the same bucket.',
      ),
      q(
        'java-string',
        'Core Java',
        'Why is java.lang.String designed as an immutable class?',
        'Thread safety, safe String Pool sharing, cached hash codes, and security for classpaths/URLs',
        [
          'Because the JVM cannot allocate mutable byte arrays on the heap',
          'To allow operator overloading like C++ string references',
          'So Strings are always stored on the thread stack instead of the heap',
        ],
        'Immutability lets Strings act safely as Map keys, share pooled literals, and remain thread-safe.',
      ),
      q(
        'java-stream-lazy',
        'Streams API',
        'When does a Java Stream pipeline (such as filter() and map()) actually execute its element transformations?',
        'Only when a terminal operation like collect(), count(), or forEach() is invoked',
        [
          'Immediately as each intermediate filter() method is chained',
          'At compile time during javac bytecode optimization',
          'Inside a background daemon ForkJoin thread before collect() is called',
        ],
        'Intermediate Stream operations are lazy and evaluate only upon invoking a terminal operation.',
      ),
      q(
        'java-exceptions',
        'Exception Handling',
        'What distinguishes Checked Exceptions from RuntimeExceptions in Java?',
        'Checked exceptions must be declared in throws or caught at compile time; RuntimeExceptions do not',
        [
          'RuntimeExceptions cannot be caught inside a try/catch block',
          'Checked exceptions halt the JVM immediately without running finally blocks',
          'RuntimeExceptions always consume zero stack trace memory',
        ],
        'Compiler enforces handling of checked exceptions (e.g. IOException), unlike unchecked RuntimeExceptions.',
      ),
      q(
        'java-concurrency',
        'Concurrency',
        'Which collection should you prefer in Java for high-concurrency reads and writes across threads without locking the entire map?',
        'ConcurrentHashMap',
        ['Synchronized LinkedList', 'Vector wrapped with HashMap', 'ArrayDeque'],
        'ConcurrentHashMap uses fine-grained bucket locking and lock-free reads for safe concurrent scaling.',
      ),
      q(
        'java-gc',
        'JVM Internals',
        'When is an object in the Java heap eligible for Garbage Collection?',
        'When it is no longer reachable from any live GC Root (such as active stack frames or static references)',
        [
          'As soon as its local method returns, even if stored in a static field',
          'Immediately when System.gc() is declared inside an interface',
          'Only after the application explicitly calls free() on the reference',
        ],
        'JVM collectors use reachability analysis from GC roots, safely handling isolated cyclic references.',
      ),
    ],
  },
  {
    match: (n) => n === 'python' || n.includes('python'),
    questions: [
      q(
        'py-mutable-default',
        'Gotchas & Scope',
        'What is the risk of writing `def add_item(x, bucket=[]):` in Python?',
        'The empty list is created once at function definition time and shared across all calls that omit bucket',
        [
          'Python raises a SyntaxError when a list is used as a default value',
          'Every call spawns a new copy of the entire module globals dictionary',
          'Lists cannot be mutated inside Python functions without a global keyword',
        ],
        'Default parameter values evaluate once at def time; use bucket=None and initialize inside the function.',
      ),
      q(
        'py-tuple-list',
        'Data Structures',
        'Why can a Python tuple of integers be used as a dictionary key whereas a list cannot?',
        'Tuples of immutable items are hashable and immutable; lists are mutable and unhashable',
        [
          'Lists are stored as linked nodes while tuples use B-Trees',
          'Dictionaries only accept fixed 64-byte keys',
          'Tuples bypass Python’s __hash__ protocol altogether',
        ],
        'Dictionary keys require stable hashability; mutable lists raise TypeError: unhashable type.',
      ),
      q(
        'py-generator',
        'Generators & Memory',
        'What is the main advantage of using a generator (`yield`) instead of returning a full list when processing 10 million log lines?',
        'Values are produced lazily one item at a time, keeping memory usage near O(1)',
        [
          'Generators automatically parallelize execution across all CPU cores without the GIL',
          'Generators compile directly into C machine code at runtime',
          'Generators support random O(1) index slicing like result[-1]',
        ],
        'Generators yield items on demand without buffering the entire dataset in RAM.',
      ),
      q(
        'py-gil',
        'Concurrency',
        'In CPython, why do CPU-bound multi-threaded workloads often use `multiprocessing` instead of `threading`?',
        'The Global Interpreter Lock (GIL) lets only one thread execute Python bytecode at a time per process',
        [
          'Python threads cannot share memory inside the same process',
          'The threading module only runs on Linux and fails on macOS',
          'multiprocessing skips serialization overhead by sharing stack frames',
        ],
        'The GIL serializes CPU-bound bytecode execution in threads; separate processes achieve true multi-core CPU parallelism.',
      ),
      q(
        'py-dict-set',
        'Time Complexity',
        'Checking `x in my_set` vs `x in my_list` for 1,000,000 items has what average time complexities?',
        'O(1) average for set (hash table) vs O(n) linear scan for list',
        [
          'O(log n) for set vs O(1) for list',
          'O(n) for both because `in` iterates element by element',
          'O(1) for both when items are integers',
        ],
        'Sets and dicts use open-addressed hash tables for O(1) average membership checks.',
      ),
      q(
        'py-context',
        'Resource Management',
        'Why is `with open(path) as f:` preferred over calling `f = open(path)` and `f.close()` manually?',
        'The context manager guarantees __exit__ closes the file even if an exception is raised inside the block',
        [
          'It caches the entire file in browser localStorage automatically',
          'It bypasses OS file descriptor limits completely',
          'It encrypts the file contents on disk',
        ],
        'Context managers ensure deterministic cleanup on normal exit or exception paths.',
      ),
    ],
  },
  {
    match: (n) => n === 'c programming' || n === 'c',
    questions: [
      q(
        'c-malloc-free',
        'Heap Memory',
        'What bug occurs when a C function returns a pointer to a local stack-allocated array?',
        'A dangling pointer / undefined behavior because the stack frame is reclaimed once the function returns',
        [
          'The array is automatically promoted to the heap by the C runtime',
          'A compile-time exception prevents linking libc',
          'The values remain guaranteed valid until main() exits',
        ],
        'Returning addresses of automatic stack variables leaves a dangling pointer once the stack frame pops.',
      ),
      q(
        'c-sizeof-ptr',
        'Pointers & Arrays',
        'Inside `void fn(int arr[])`, what does `sizeof(arr)` evaluate to on a 64-bit platform?',
        'The size of an `int*` pointer (8 bytes), because array parameters decay to pointers',
        [
          'The total byte length of the caller’s array',
          'Always 4 bytes regardless of CPU architecture',
          'A compile error unless arr length is constant',
        ],
        'Array arguments decay to pointers in C functions, so length must be passed explicitly.',
      ),
      q(
        'c-static',
        'Storage Classes',
        'What does marking a top-level C function or global variable `static` enforce?',
        'Internal linkage: the symbol is visible only within the current translation unit (.c file)',
        [
          'The variable cannot be modified after initialization',
          'The variable is allocated dynamically on the heap',
          'The function runs once automatically before main()',
        ],
        'File-scope static restricts linkage to the translation unit, preventing symbol collisions across object files.',
      ),
      q(
        'c-free-twice',
        'Memory Safety',
        'Why should pointers be set to NULL after `free(ptr)` and why is double-free dangerous?',
        'Calling free() twice on the same address corrupts allocator metadata and leads to crashes or security exploits',
        [
          'free(NULL) causes an immediate segmentation fault in ISO C',
          'Double-free only leaks 4 bytes of stack memory',
          'Setting ptr = NULL forces the OS to zero out swap space',
        ],
        'free(NULL) is guaranteed safe no-op by the C standard, whereas double-free corrupts heap structures.',
      ),
      q(
        'c-null-term',
        'Strings',
        'What happens if a C char buffer lacks a terminating `\\0` byte and is passed to `strlen()`?',
        'strlen reads past the buffer until it encounters a random zero byte or triggers a segfault',
        [
          'strlen reads the hidden length header stored at index -1',
          'The compiler pads missing null bytes at runtime automatically',
          'strlen returns 0 immediately',
        ],
        'C strings rely on the null terminator sentinel; omitting it causes out-of-bounds memory reads.',
      ),
      q(
        'c-const-ptr',
        'Declarations',
        'What is the meaning of `const char *p` in C?',
        'p is a mutable pointer pointing to read-only characters (`*p` cannot be modified through p)',
        [
          'p itself cannot be reassigned, though `*p` can change',
          'Neither p nor `*p` can ever change',
          'p points to volatile hardware I/O registers',
        ],
        '`const char *p` protects the pointed-to data from modification via p, while p can point elsewhere.',
      ),
    ],
  },
  {
    match: (n) => n === 'javascript' || n === 'typescript',
    questions: [
      q(
        'js-event-loop',
        'Async & Event Loop',
        'In the JavaScript event loop, which queue runs first right after the current synchronous call stack clears?',
        'The microtask queue (Promise callbacks / queueMicrotask) before macrotasks like setTimeout(..., 0)',
        [
          'setTimeout callbacks always run before resolved Promise.then callbacks',
          'WebWorker threads pause the main thread until setInterval completes',
          'HTTP responses execute synchronously inside the current stack frame',
        ],
        'Microtasks drain completely before the event loop picks the next macrotask.',
      ),
      q(
        'js-closure',
        'Closures',
        'What enables an inner JavaScript function to still access variables from its outer function after the outer function has returned?',
        'A lexical closure capturing references to the outer function’s scope environment',
        [
          'Automatic copying of all variables into window.localStorage',
          'JavaScript hoists every local variable into global scope at runtime',
          'The `this` keyword permanently binds lexical variables',
        ],
        'Functions retain a reference to their creation lexical environment via closures.',
      ),
      q(
        'ts-unknown-any',
        'TypeScript Safety',
        'Why is `unknown` preferred over `any` in TypeScript when accepting untrusted JSON or API inputs?',
        '`unknown` forces type narrowing or validation before properties/methods can be accessed, whereas `any` disables type checking',
        [
          '`unknown` generates faster V8 machine code at runtime',
          '`any` causes a runtime exception if assigned a string',
          '`unknown` automatically validates Zod schemas at compile time',
        ],
        '`unknown` is type-safe because TypeScript requires narrowing before usage.',
      ),
      q(
        'js-promise-all',
        'Promises',
        'When running 3 independent API fetches concurrently, what happens if one rejects inside `Promise.all([p1, p2, p3])`?',
        'Promise.all rejects immediately with that error; use Promise.allSettled() if you need all outcomes regardless of failures',
        [
          'Promise.all silently drops failed promises and returns only successes',
          'Promise.all retries the failed promise 3 times automatically',
          'The remaining promises are forcibly aborted at the TCP socket layer',
        ],
        'Promise.all fails fast on first rejection; Promise.allSettled preserves every fulfilled/rejected result.',
      ),
      q(
        'js-equality',
        'Semantics',
        'Why should `===` be preferred over `==` in JavaScript codebases?',
        '`===` checks both type and value without unexpected implicit type coercion',
        [
          '`==` performs deep structural comparison of objects and arrays',
          '`===` works on arrays to compare elements automatically',
          '`==` throws a TypeError when comparing numbers and strings',
        ],
        'Strict equality prevents coercion bugs such as `0 == ""` or `"0" == false` evaluating true.',
      ),
      q(
        'ts-discriminated',
        'Type Narrowing',
        'How does a TypeScript discriminated union (e.g., `status: "ok" | "error"`) help eliminate runtime bugs?',
        'Checking the common literal discriminant narrows the object type safely in each branch and enables exhaustive checks',
        [
          'It encrypts enum values inside the production JS bundle',
          'It eliminates the need for null checks on optional API fields at runtime',
          'It converts union types into SQL enums automatically',
        ],
        'Exhaustive narrowing over literal tags lets the compiler catch unhandled response states.',
      ),
    ],
  },
  {
    match: (n) => n === 'react' || n === 'next.js' || n.includes('frontend'),
    questions: [
      q(
        'react-keys',
        'Reconciliation',
        'Why is using an array index as a React `key` problematic when list items can be reordered, inserted, or deleted?',
        'React ties component state and DOM identity to index positions, causing stale state or incorrect UI updates on reorder',
        [
          'React forbids numeric keys and refuses to render the list',
          'Array index keys double the number of network requests per item',
          'Browser CSS selectors stop matching when keys are numbers',
        ],
        'Stable unique item IDs let React reconcile moved or deleted rows accurately.',
      ),
      q(
        'react-immutability',
        'State Management',
        'Why must React state arrays/objects be updated immutably (creating a new copy) instead of calling `items.push(x); setItems(items)`?',
        'React compares object references with Object.is(); mutating in place keeps the same reference so re-render may be skipped',
        [
          'V8 freezes all arrays passed into useState hooks',
          'Direct mutation corrupts browser IndexedDB storage',
          'React throws a ReferenceError whenever push() is called in JSX files',
        ],
        'New references guarantee React detects state changes cleanly and supports concurrent rendering.',
      ),
      q(
        'react-effect-cleanup',
        'Hooks & Effects',
        'When subscribing to a timer, WebSocket, or event listener inside `useEffect`, what prevents memory leaks and duplicate listeners?',
        'Returning a cleanup function from useEffect that clears the timer or removes the listener',
        [
          'Omitting the dependency array completely',
          'Calling useState inside a setInterval without cleanup',
          'Wrapping the component in CSS overflow: hidden',
        ],
        'React executes the useEffect cleanup callback before re-running the effect or unmounting the component.',
      ),
      q(
        'fe-xss',
        'Web Security',
        'Why is rendering raw unsanitized HTML via `dangerouslySetInnerHTML` risky?',
        'It opens Cross-Site Scripting (XSS) vulnerabilities allowing injected scripts to run in the user’s session',
        [
          'It disables TLS encryption on API calls',
          'It forces all CSS files to load synchronously',
          'It exposes database SQL credentials directly',
        ],
        'Always sanitize untrusted HTML or render escaped JSX text nodes to prevent XSS.',
      ),
      q(
        'fe-a11y',
        'Accessibility',
        'Why should clickable actions use native `<button>` elements rather than `<div onClick={...}>`?',
        'Native buttons provide built-in keyboard focus (Tab/Enter/Space), disabled semantics, and screen-reader roles',
        [
          'Div elements cannot trigger onClick events in modern browsers',
          'Button tags skip React synthetic event bubbling',
          'Screen readers only parse elements styled with Tailwind CSS',
        ],
        'Semantic HTML guarantees keyboard and assistive-technology accessibility out of the box.',
      ),
      q(
        'fe-stale-closure',
        'State Updates',
        'Inside an async callback or rapid multiple updates, why is `setCount(c => c + 1)` safer than `setCount(count + 1)`?',
        'Functional updates read the latest queued state rather than a potentially stale closure value',
        [
          'Functional updates persist state across full browser reloads',
          'Calling setCount(count + 1) blocks the main thread',
          'React batches only arrow functions and ignores direct values',
        ],
        'Functional updaters avoid lost increments during batched or asynchronous state updates.',
      ),
    ],
  },
  {
    match: (n) =>
      n === 'sql' ||
      n === 'postgresql' ||
      n === 'mysql' ||
      n.includes('dbms') ||
      n === 'mongodb' ||
      n === 'redis',
    questions: [
      q(
        'db-sqli',
        'Query Security',
        'What is the primary defense against SQL Injection in application queries?',
        'Using parameterized queries / prepared statements rather than string concatenation',
        [
          'Converting SQL keywords to lowercase before concatenation',
          'Escaping only single quotes inside frontend React inputs',
          'Hiding table names inside environment variables',
        ],
        'Parameterized queries separate SQL structure from bound parameter values at the protocol level.',
      ),
      q(
        'db-where-having',
        'SQL Semantics',
        'In SQL, what is the difference between `WHERE` and `HAVING`?',
        'WHERE filters individual rows before GROUP BY aggregation; HAVING filters grouped results after aggregation',
        [
          'HAVING is only valid in PostgreSQL, whereas WHERE works in MySQL',
          'WHERE can filter aggregate SUM()/COUNT() values directly without GROUP BY',
          'HAVING automatically creates a B-Tree index on the grouped column',
        ],
        'Row-level predicates belong in WHERE; aggregate group predicates belong in HAVING.',
      ),
      q(
        'db-index-tradeoff',
        'Indexing',
        'Adding a B-Tree index to a column speeds up filtered reads, but what is the main trade-off?',
        'Higher disk/memory usage and slightly slower INSERT/UPDATE/DELETE writes because indexes must stay updated',
        [
          'Reads become unordered and return inconsistent rows',
          'Foreign key constraints stop working on indexed columns',
          'Transactions lose ACID isolation guarantees',
        ],
        'Every write modifying indexed columns must update the index structure as well as the heap table.',
      ),
      q(
        'db-acid',
        'Transactions',
        'What does the "A" (Atomicity) property in ACID transactions guarantee?',
        'Either all statements in the transaction commit together, or none take effect on rollback/failure',
        [
          'Queries always execute alphabetically across tables',
          'Every table must store data in denormalized JSON blobs',
          'Concurrent connections share uncommitted dirty reads',
        ],
        'Atomicity prevents partial updates such as debiting one account without crediting the destination.',
      ),
      q(
        'db-n-plus-1',
        'Performance',
        'What causes the N+1 query problem in ORM/backend APIs, and how is it fixed?',
        'Fetching N parent rows then running 1 query per row inside a loop; fix via JOINs or batched IN/ANY queries',
        [
          'Returning more than 100 columns in a single SELECT',
          'Using UUID primary keys instead of auto-increment integers',
          'Sorting rows without an ORDER BY clause',
        ],
        'Batch loading or JOIN queries eliminate N+1 round-trips between app and database.',
      ),
      q(
        'db-joins',
        'Relational Joins',
        'When listing all students along with their optional projects (including students with 0 projects), which join is required?',
        'LEFT JOIN from students to projects',
        [
          'INNER JOIN from students to projects',
          'CROSS JOIN without an ON condition',
          'RIGHT JOIN where projects have NULL titles',
        ],
        'LEFT JOIN preserves every row from the left table even when no matching right-side row exists.',
      ),
    ],
  },
  {
    match: (n) =>
      n.includes('node') ||
      n.includes('express') ||
      n.includes('fastapi') ||
      n.includes('django') ||
      n.includes('spring') ||
      n.includes('rest') ||
      n.includes('systems analysis'),
    questions: [
      q(
        'api-401-403',
        'Auth Semantics',
        'When should an API return HTTP 401 vs HTTP 403?',
        '401 when the caller is unauthenticated/invalid token; 403 when authenticated but lacking permission/role for the resource',
        [
          '401 for missing JSON fields; 403 for database timeouts',
          '403 whenever a password is expired; 401 for rate limits',
          'Both codes mean the endpoint URL does not exist',
        ],
        '401 Unauthorized means unauthenticated; 403 Forbidden means authenticated without authorization.',
      ),
      q(
        'api-idempotency',
        'HTTP Contracts',
        'Which HTTP methods are designed to be idempotent so safe retries produce the same resource state?',
        'GET, PUT, and DELETE (unlike POST)',
        [
          'POST and PATCH only',
          'Every HTTP method including POST is automatically idempotent',
          'Only OPTIONS and POST',
        ],
        'Repeating identical GET/PUT/DELETE requests leaves server state identical, whereas repeated POST creates duplicates.',
      ),
      q(
        'api-validation',
        'Security & Contracts',
        'Why must backend APIs derive user identity from verified session/JWT claims rather than trusting `userId` in the JSON body?',
        'Any client can forge request JSON bodies, causing Insecure Direct Object Reference (IDOR) privilege escalation',
        [
          'JSON parsers cannot serialize UUID strings reliably',
          'JWT headers compress payload bytes by 90%',
          'CORS automatically strips `userId` fields from POST bodies',
        ],
        'Server-verified authentication context prevents IDOR attacks where users tamper with IDs.',
      ),
      q(
        'api-pagination',
        'Scalability',
        'Why should list endpoints enforce pagination (`limit` / cursor) rather than returning an entire table?',
        'Unbounded responses exhaust server memory, DB I/O, and client rendering under large datasets',
        [
          'HTTP/1.1 rejects JSON arrays larger than 50 elements',
          'Databases delete unpaginated rows after reads',
          'TLS certificates expire faster on large payloads',
        ],
        'Bounded queries protect tail latency and prevent OOM crashes.',
      ),
      q(
        'api-rate-limit',
        'Resilience',
        'What HTTP status code should an API return when a client exceeds rate limits on login or quiz endpoints?',
        '429 Too Many Requests',
        ['302 Found', '418 I’m a teapot', '204 No Content'],
        '429 signals explicit throttling so legitimate clients can back off with Retry-After.',
      ),
      q(
        'api-dto',
        'Data Privacy',
        'Why should API responses map database rows through explicit field projections instead of returning `SELECT *` on user tables?',
        'To avoid leaking sensitive columns like password_hash, internal tokens, or private metadata',
        [
          'SQL forbids selecting more than 5 columns over TCP',
          'EXPLICIT projections turn SQL queries into NoSQL documents',
          'Browser fetch() strips fields alphabetically when using SELECT *',
        ],
        'Allowlisted projections prevent accidental exposure of credentials and internal fields.',
      ),
    ],
  },
  {
    match: (n) =>
      n.includes('data structures') ||
      n.includes('object-oriented') ||
      n.includes('operating systems') ||
      n.includes('computer networks') ||
      n.includes('system design') ||
      n.includes('quality control'),
    questions: [
      q(
        'cs-binary-search',
        'Algorithms',
        'What precondition must hold before binary search can find a target in O(log n) time?',
        'The search space / array must be sorted (or monotonic under the predicate)',
        [
          'The array must have an even number of distinct elements',
          'The array must be stored inside a singly linked list',
          'All elements must be positive integers',
        ],
        'Binary search relies on monotonic ordering to discard half of the search interval per step.',
      ),
      q(
        'cs-bfs-dfs',
        'Graph Traversal',
        'Which traversal guarantees finding the shortest path (minimum edge count) in an unweighted graph?',
        'Breadth-First Search (BFS) using a FIFO queue',
        [
          'Depth-First Search (DFS) using recursion',
          'Topological Sort on undirected graphs',
          'Union-Find path compression',
        ],
        'BFS explores vertices layer by layer in increasing distance from the source.',
      ),
      q(
        'cs-process-thread',
        'Operating Systems',
        'What is the key resource difference between threads of the same process vs separate OS processes?',
        'Threads share the process address space/heap while processes have isolated virtual memory spaces',
        [
          'Processes share stack frames whereas threads have isolated heaps',
          'Threads cannot run on multi-core CPUs simultaneously',
          'Processes never require context switches from the kernel',
        ],
        'Shared virtual memory makes inter-thread communication fast, at the cost of synchronization safety.',
      ),
      q(
        'cs-tls',
        'Networking & Security',
        'What does HTTPS (TLS) protect against that plain HTTP cannot?',
        'Eavesdropping and man-in-the-middle tampering, while authenticating the server’s identity via certificates',
        [
          'Eliminating the need for backend authorization checks',
          'Automatically preventing SQL injection in form inputs',
          'Making server CPU usage zero during JSON serialization',
        ],
        'TLS provides confidentiality, integrity, and server authentication in transit.',
      ),
      q(
        'cs-cache',
        'System Design',
        'In a read-heavy cache-aside architecture (e.g. Redis + Postgres), what happens on a cache miss?',
        'The app queries the database, populates the cache with a TTL, and returns the data to the caller',
        [
          'The app returns HTTP 404 permanently',
          'The database automatically deletes the missing key from disk',
          'Redis broadcasts the request to browser cookies',
        ],
        'Cache-aside populates Redis lazily on cache miss with bounded TTL to avoid stale drift.',
      ),
      q(
        'cs-deadlock',
        'Concurrency',
        'If Thread A locks Resource 1 then waits for Resource 2, while Thread B locks Resource 2 then waits for Resource 1, what prevents deadlock?',
        'Enforcing a consistent global lock acquisition order (e.g., always lock Resource 1 before Resource 2)',
        [
          'Increasing CPU thread count inside the kernel scheduler',
          'Holding locks indefinitely without timeouts',
          'Disabling mutexes during concurrent writes',
        ],
        'Consistent lock ordering breaks circular wait, one of the four Coffman conditions.',
      ),
    ],
  },
  {
    match: (n) =>
      n.includes('docker') ||
      n.includes('kubernetes') ||
      n.includes('aws') ||
      n.includes('azure') ||
      n.includes('google cloud') ||
      n.includes('ci/cd') ||
      n.includes('linux') ||
      n.includes('git'),
    questions: [
      q(
        'devops-docker-stage',
        'Containers',
        'Why do production Dockerfiles use multi-stage builds?',
        'To compile in a build stage and copy only runtime artifacts into a slim final image, shrinking size and attack surface',
        [
          'Because Docker limits single-stage files to 10 RUN commands',
          'Multi-stage builds disable container networking automatically',
          'Single-stage images cannot run Node.js or Python',
        ],
        'Excluding build toolchains and dev dependencies lowers image size and CVE exposure.',
      ),
      q(
        'devops-iam',
        'Cloud Security',
        'What does the Principle of Least Privilege mean when configuring AWS/Cloud IAM roles?',
        'Granting each service or user only the exact permissions and resource ARNs required for its job',
        [
          'Giving every container AdministratorAccess inside VPC subnets',
          'Storing root AWS keys inside git repositories for team access',
          'Disabling HTTPS healthchecks between load balancers',
        ],
        'Scoped IAM policies limit blast radius if a credential or workload is compromised.',
      ),
      q(
        'devops-k8s',
        'Orchestration',
        'In Kubernetes, why should production workloads be managed by a Deployment rather than a standalone bare Pod?',
        'Deployments manage ReplicaSets for self-healing, scaling, and zero-downtime rolling updates',
        [
          'Standalone Pods cannot open network ports inside a cluster',
          'Deployments bypass Linux namespaces cleanly',
          'Bare Pods expire automatically every 60 seconds',
        ],
        'Bare Pods are not rescheduled if a node fails; Deployments maintain desired replica state.',
      ),
      q(
        'devops-git',
        'Version Control',
        'Why should you never force-push (`git push --force`) rewritten history onto a shared `main` branch?',
        'It overwrites shared commits, breaking collaborators’ local histories and risking lost work',
        [
          'Git blocks commits larger than 100 lines on main',
          'Force-pushing automatically deletes remote Docker images',
          'Git hashes cease to be SHA-1/SHA-256 after force push',
        ],
        'Reserve rebasing/force-with-lease for personal feature branches before merging.',
      ),
      q(
        'devops-cicd',
        'CI/CD',
        'What is the core benefit of running typechecks, unit tests, and security scans in CI before merging pull requests?',
        'Catching regressions and broken builds automatically before code hits main or production',
        [
          'Skipping local testing on developer laptops altogether',
          'Eliminating the need for database schema migrations',
          'Turning synchronous functions into async microservices',
        ],
        'Automated PR gates uphold code health and release confidence.',
      ),
      q(
        'devops-linux-perm',
        'Linux',
        'What does `chmod 600 ~/.ssh/id_ed25519` enforce on a Linux/macOS host?',
        'Only the file owner can read and write the private key; group and other users have zero access',
        [
          'All users on the machine can execute the key as a script',
          'The file becomes read-only across the entire filesystem including root',
          'The key is uploaded automatically to GitHub',
        ],
        '600 = rw-------; SSH clients reject private keys readable by group or world.',
      ),
    ],
  },
  {
    match: (n) =>
      n.includes('machine learning') ||
      n.includes('deep learning') ||
      n.includes('pandas') ||
      n.includes('nlp') ||
      n.includes('power bi') ||
      n.includes('analyzing data') ||
      n === 'mathematics',
    questions: [
      q(
        'ai-leakage',
        'ML Evaluation',
        'Why must scalers/normalizers (like StandardScaler) be fit ONLY on the training split and applied via `.transform()` to validation/test data?',
        'Fitting on test/full data causes data leakage, artificially inflating evaluation metrics',
        [
          'Scikit-learn throws an OOM error when transform() runs on small test sets',
          'Test splits must remain completely raw unscaled integers',
          'Fitting on training data reduces gradient descent learning rate to zero',
        ],
        'Preventing distribution leakage ensures test metrics honestly reflect unseen real-world performance.',
      ),
      q(
        'ai-f1',
        'Metrics',
        'When evaluating a fraud classifier where 99.5% of transactions are legitimate, why is Accuracy misleading compared to Precision/Recall?',
        'A naive model predicting "not fraud" always scores 99.5% accuracy while missing 100% of actual fraud cases',
        [
          'Accuracy only works on multi-class text datasets',
          'Precision ignores true positives completely',
          'Recall can exceed 100% on imbalanced datasets',
        ],
        'Precision, Recall, and PR-AUC measure minority-class detection accurately on imbalanced problems.',
      ),
      q(
        'ai-overfit',
        'Generalization',
        'If training loss drops near 0 while validation loss starts climbing steadily, what is occurring?',
        'Overfitting: the model memorizes training noise instead of generalizing; mitigate via regularization, dropout, or more data',
        [
          'Underfitting: the model lacks capacity to learn training patterns',
          'Vanishing gradients stopping all weight updates',
          'Database indexing contention',
        ],
        'Diverging train vs validation loss signals overfitting requiring regularization or early stopping.',
      ),
      q(
        'ai-cosine',
        'Embeddings & NLP',
        'Why do semantic search systems often compare normalized text embedding vectors using Cosine Similarity instead of exact keyword matching?',
        'Cosine similarity captures semantic closeness of meaning (synonyms/paraphrases) via vector angle regardless of length',
        [
          'Cosine similarity requires zero matrix multiplication',
          'Keyword matching fails on UTF-8 English text',
          'Vectors automatically encrypt PII inside databases',
        ],
        'Vector embeddings position semantically related phrases near each other in embedding space.',
      ),
      q(
        'ai-rag',
        'Generative AI',
        'What problem does Retrieval-Augmented Generation (RAG) primarily solve for enterprise LLM apps?',
        'Grounding answers in up-to-date, domain-specific retrieved documents to reduce hallucinations without retraining weights',
        [
          'Replacing GPUs with SQLite triggers',
          'Guaranteeing deterministic sorting of relational tables',
          'Compressing Python source files into PDFs',
        ],
        'RAG supplies verifiable context chunks at inference time.',
      ),
      q(
        'ai-crossval',
        'Validation',
        'Why is k-fold cross-validation useful on medium-sized tabular datasets?',
        'Every sample participates in both training and validation across folds, giving a lower-variance estimate of model performance',
        [
          'It multiplies dataset sample count by k for final training',
          'It removes the need for a held-out test set in deployment',
          'It turns unsupervised clustering into supervised regression',
        ],
        'Cross-validation reduces variance from a single lucky/unlucky train-val split.',
      ),
    ],
  },
  {
    match: (n) =>
      n.includes('security') ||
      n.includes('ethical hacking') ||
      n.includes('cryptography') ||
      n.includes('owasp'),
    questions: [
      q(
        'sec-password',
        'Authentication',
        'Why must user passwords be stored using slow salted KDFs (bcrypt/Argon2) rather than plain SHA-256?',
        'Salts defeat rainbow tables and intentional work factors slow down GPU brute-force cracking dramatically',
        [
          'SHA-256 cannot hash strings longer than 16 characters',
          'bcrypt hashes can be decrypted back into plaintext for password recovery',
          'Salts eliminate the need for TLS over HTTPS',
        ],
        'Fast cryptographic hashes like SHA-256 can be brute-forced at billions of guesses/sec on GPUs.',
      ),
      q(
        'sec-csrf',
        'Web Security',
        'Which cookie attribute helps mitigate Cross-Site Request Forgery (CSRF) when using cookie-based sessions?',
        'SameSite=Lax or SameSite=Strict combined with anti-CSRF tokens on state-changing requests',
        [
          'Disabling HttpOnly so JavaScript can inspect session secrets',
          'Increasing cookie max-age to 365 days',
          'Storing session IDs inside query parameters',
        ],
        'SameSite + HttpOnly + CSRF tokens prevent cross-origin forged state mutations.',
      ),
      q(
        'sec-xss',
        'OWASP Top 10',
        'What makes `HttpOnly` session cookies protective if an XSS script still executes?',
        'Client-side JavaScript (`document.cookie`) cannot read `HttpOnly` cookies, blocking direct session token exfiltration',
        [
          'HttpOnly blocks all CSS animations on the page',
          'HttpOnly validates SQL queries on the backend',
          'HttpOnly encrypts HTML forms cleanly',
        ],
        'HttpOnly enforces cookie invisibility from client JS APIs.',
      ),
      q(
        'sec-jwt',
        'Tokens',
        'If a JWT is signed (JWS) rather than encrypted (JWE), what can anyone holding the token read?',
        'The base64url-decoded header and payload claims — secrets/passwords must NEVER be placed inside JWT payloads',
        [
          'Nothing, because HS256 encrypts the payload with AES-256',
          'Only the issuer URL, never custom claims',
          'The server’s private signing key directly',
        ],
        'Standard JWT signatures guarantee integrity (tamper detection), not confidentiality.',
      ),
      q(
        'sec-idor',
        'Access Control',
        'Changing `/api/orders/104` to `/api/orders/105` and viewing another user’s order is an example of what vulnerability?',
        'Broken Object Level Authorization (BOLA / IDOR)',
        [
          'Buffer Overflow',
          'Clickjacking',
          'DNS Cache Poisoning',
        ],
        'Every resource lookup must authorize ownership (`WHERE id = $1 AND owner_id = $2`).',
      ),
      q(
        'sec-csp',
        'Browser Hardening',
        'How does a strict Content-Security-Policy (CSP) mitigate XSS impact?',
        'By restricting allowed script origins and disabling inline/eval script execution in the browser',
        [
          'By replacing JSON responses with XML',
          'By hiding 404 errors in Chrome DevTools',
          'By resetting user passwords on every page load',
        ],
        'CSP provides defense-in-depth controlling what scripts/resources a page may execute.',
      ),
    ],
  },
];

/** Group fallback banks so EVERY one of the 13 skill groups has specialized questions. */
const GROUP_FALLBACK_BANKS: Record<string, QuizBankQuestion[]> = {
  'Programming Languages': [
    q(
      'pl-static-types',
      'Language Fundamentals',
      'What primary advantage do statically checked type annotations provide in large teams?',
      'Catching interface mismatches and null/type errors at compile time with stronger IDE refactoring',
      [
        'Eliminating unit tests completely',
        'Removing all runtime I/O latency',
        'Bypassing input validation on external APIs',
      ],
      'Static type checks surface contract errors immediately before code hits production.',
    ),
    q(
      'pl-pure',
      'Code Design',
      'Why do clean codebases isolate pure deterministic logic from side-effecting I/O (network/DB)?',
      'Pure functions are fast and deterministic to unit test without heavy mocking',
      [
        'Because pure functions run inside the GPU shader pipeline',
        'Side effects are illegal inside async functions',
        'Compilers forbid printing logs inside pure modules',
      ],
      'Separating core logic from I/O boundaries maximizes testability and maintainability.',
    ),
    q(
      'pl-recursion',
      'Control Flow',
      'What happens if a recursive algorithm omits a reachable base case?',
      'Infinite recursion exhausts the call stack, causing a stack overflow crash',
      [
        'The compiler converts recursion into a database trigger',
        'Memory usage drops to O(1) automatically',
        'The loop terminates after 100 iterations safely',
      ],
      'Every recursive path must converge toward a terminating base case.',
    ),
    q(
      'pl-edge',
      'Reliability',
      'When writing algorithmic utilities, which boundary inputs should always have unit tests?',
      'Empty inputs, single-element collections, duplicates, and null/negative boundaries',
      [
        'Only happy-path 5-element ascending inputs',
        'Only randomized 10MB files without assertions',
        'Only outputs printed to console manually',
      ],
      'Boundary cases catch off-by-one and empty-collection defects early.',
    ),
  ],
  'Frontend Development': [
    q(
      'fe-layout',
      'Responsive UI',
      'When building a two-dimensional dashboard card grid that adapts across mobile and desktop, which CSS tool fits cleanly?',
      'CSS Grid (`grid-template-columns`) with responsive breakpoints',
      [
        'Fixed pixel `position: absolute` coordinates on every card',
        'HTML `<table>` tags for page layout',
        'Inline `<br>` tags inside headings',
      ],
      'CSS Grid and Flexbox adapt cleanly across viewport widths without brittle offsets.',
    ),
    q(
      'fe-cors',
      'Browser Networking',
      'Why does a browser block an API fetch across different origins unless the backend sets CORS headers?',
      'Same-Origin Policy prevents arbitrary malicious websites from reading authenticated cross-origin data',
      [
        'Browsers cannot parse JSON from port 4000',
        'CORS encrypts TLS certificates on localhost',
        'HTTP POST requests do not support headers without CORS',
      ],
      'CORS lets servers explicitly whitelist trusted frontend origins.',
    ),
    q(
      'fe-perf',
      'Web Performance',
      'What helps reduce Largest Contentful Paint (LCP) and bundle size in modern React SPAs?',
      'Route-level code splitting (`React.lazy`), optimizing image assets, and avoiding blocking scripts',
      [
        'Loading all 3rd-party SDKs synchronously in `<head>`',
        'Disabling gzip/brotli compression on static assets',
        'Re-fetching static config on every mousemove event',
      ],
      'Code splitting and lean assets ship only what the active route needs.',
    ),
  ],
  'Backend & APIs': [
    q(
      'be-migrations',
      'Schema Evolution',
      'Why are versioned SQL migrations preferred over manually editing tables in a production DB console?',
      'Migrations are repeatable, code-reviewed, and keep dev, CI, and production schemas synchronized',
      [
        'Migrations bypass PostgreSQL transaction locks',
        'Manual edits double storage capacity automatically',
        'SQL migrations convert relational data into CSV files',
      ],
      'Tracked migrations guarantee reproducible deployments across environments.',
    ),
    q(
      'be-graceful',
      'Reliability',
      'What should an API server do when receiving invalid JSON fields from a client?',
      'Validate against a schema (e.g. Zod/Pydantic) and return HTTP 400 with field-level errors without crashing',
      [
        'Return HTTP 500 with raw database stack traces',
        'Write null values silently into required columns',
        'Restart the Node/Python process cleanly',
      ],
      'Fail fast with structured 400 errors instead of propagating invalid input to business logic.',
    ),
  ],
  'Databases & Storage': [
    q(
      'dbs-norm',
      'Schema Design',
      'What problem does normalizing repeated child entities (like student skills or order items) into a separate table solve?',
      'Eliminates update anomalies, duplicated strings, and unbounded comma-separated columns',
      [
        'Removes the need for primary keys',
        'Eliminates JOINs on all analytical queries',
        'Compresses binary PDFs inside VARCHAR columns',
      ],
      'Normalized foreign-key tables preserve referential integrity cleanly.',
    ),
    q(
      'dbs-redis-ttl',
      'Caching',
      'Why should cached entries in Redis typically set a Time-To-Live (TTL) expiration?',
      'To bound stale data duration and prevent unbounded memory exhaustion over time',
      [
        'Because Redis deletes keys without TTL on every restart immediately',
        'TTL encrypts cached values with AES',
        'TTL enables SQL JOINs inside Redis',
      ],
      'TTLs + eviction policies keep in-memory caches fresh and bounded.',
    ),
  ],
  'Core CS & Systems': [
    q(
      'ccs-test',
      'Testing Pyramid',
      'How do unit tests differ from end-to-end integration tests?',
      'Unit tests isolate single functions fast; integration/E2E tests verify real routes, DB queries, and workflows end-to-end',
      [
        'Unit tests require Docker containers while E2E tests do not',
        'E2E tests run faster than pure function tests',
        'Unit tests skip assertions by default',
      ],
      'Combining fast unit checks with critical-path E2E tests balances speed and confidence.',
    ),
    q(
      'ccs-solid',
      'Architecture',
      'What does the Single Responsibility Principle promote when structuring modules?',
      'Keeping each module or function focused on one cohesive concern so changes stay localized',
      [
        'Putting all database, UI, and auth code into one file',
        'Duplicating validation helpers across every route',
        'Disabling TypeScript strict mode',
      ],
      'Cohesive modules avoid ripple bugs when requirements evolve.',
    ),
  ],
  'Mobile Development': [
    q(
      'mob-state',
      'Mobile Engineering',
      'Why must heavy network requests or image decoding stay off the mobile UI main thread?',
      'Blocking the main UI thread drops frames (jank), freezes gestures, and can trigger OS ANR/watchdog kills',
      [
        'Mobile CPUs only allow network packets on the background battery thread',
        'iOS forbids JSON parsing on Wi-Fi connections',
        'Async tasks bypass TLS certificates',
      ],
      'Keeping the UI thread strictly for layout/rendering guarantees smooth 60–120fps interactions.',
    ),
    q(
      'mob-offline',
      'Resilience',
      'What makes mobile apps feel reliable on flaky cellular connections?',
      'Caching read views locally, showing explicit loading/error states, and making retry actions idempotent',
      [
        'Blocking the screen with alert popups every 2 seconds',
        'Clearing user login tokens whenever signal drops',
        'Disabling request timeouts',
      ],
      'Graceful offline/retry handling prevents lost user actions.',
    ),
    q(
      'mob-list',
      'Performance',
      'Why do React Native FlatList / Android RecyclerView / Flutter ListView.builder recycle off-screen rows?',
      'Rendering only visible viewport items keeps memory and scroll performance constant for huge lists',
      [
        'Because mobile screens cannot scroll more than 20 rows',
        'Recycling compresses images into PNGs automatically',
        'It eliminates the need for unique item keys',
      ],
      'Virtualization avoids allocating thousands of native view instances simultaneously.',
    ),
    q(
      'mob-sec',
      'Mobile Security',
      'Where should refresh tokens or sensitive credentials be stored on iOS/Android devices?',
      'Platform secure enclaves (iOS Keychain / Android EncryptedSharedPreferences/Keystore), not plaintext logs or world-readable prefs',
      [
        'Hardcoded inside client JavaScript/Kotlin constants',
        'Inside unencrypted URL query strings',
        'Plaintext files on shared SD storage',
      ],
      'Hardware-backed secure storage protects tokens even if device files are inspected.',
    ),
  ],
  'Design & Creative': [
    q(
      'des-contrast',
      'Accessibility & UI',
      'Why does WCAG contrast ratio (>= 4.5:1 for body text) matter in product interfaces?',
      'It ensures legibility across visual impairments, bright sunlight, and diverse display calibrations',
      [
        'It makes CSS files download faster',
        'It prevents XSS attacks inside SVG icons',
        'Low-contrast grey text improves reading speed',
      ],
      'Accessible typography and contrast improve clarity for every user.',
    ),
    q(
      'des-hierarchy',
      'Visual Hierarchy',
      'How should a SaaS dashboard prevent cognitive overload on information-dense pages?',
      'Progressive disclosure (cards + drill-down drawers), clear primary CTAs, and consistent whitespace',
      [
        'Placing every possible form field expanded simultaneously on one screen',
        'Using 8 competing bright accent colors per card',
        'Removing labels from icons and buttons',
      ],
      'Progressive disclosure keeps top-level scanning effortless while preserving deep details on click.',
    ),
    q(
      'des-tokens',
      'Design Systems',
      'What is the purpose of reusable design tokens (spacing, colors, border radii) in Figma and CSS?',
      'Maintaining visual consistency across teams and enabling fast theme/brand updates from one source of truth',
      [
        'Disabling responsive breakpoints on mobile devices',
        'Converting raster PNGs into 3D meshes',
        'Preventing keyboard navigation inside forms',
      ],
      'Shared tokens unify design handoff and engineering implementation.',
    ),
    q(
      'des-usability',
      'UX Research',
      'When observing usability testing sessions, what should the facilitator avoid?',
      'Leading the participant or explaining "how they were supposed to click" before observing natural friction',
      [
        'Recording where users hesitate or misinterpret labels',
        'Testing realistic end-to-end tasks',
        'Iterating prototypes based on observed bottlenecks',
      ],
      'Unbiased task observation reveals genuine mental-model mismatches.',
    ),
  ],
  'Business & Management': [
    q(
      'biz-metric',
      'Product & Analytics',
      'What distinguishes an actionable North Star / outcome metric from a vanity metric?',
      'Outcome metrics measure real delivered user value & retention rather than raw surface counts like unengaged pageviews',
      [
        'Vanity metrics require SQL while outcome metrics only use Excel',
        'Outcome metrics always increase even when users churn',
        'Vanity metrics track revenue and retention accurately',
      ],
      'Outcome metrics guide decisions toward sustainable value creation.',
    ),
    q(
      'biz-prioritize',
      'Prioritization',
      'How do product teams evaluate competing features objectively in frameworks like RICE?',
      'Scoring Reach, Impact, and Confidence relative to engineering Effort',
      [
        'Building whichever feature has the longest title first',
        'Skipping customer discovery to ship faster',
        'Estimating effort only after production launch',
      ],
      'Structured scoring weighs user impact against implementation cost transparently.',
    ),
    q(
      'biz-agile',
      'Delivery',
      'What is the core objective of a sprint retrospective in Scrum?',
      'Inspecting team workflows and selecting concrete process improvements for the next iteration',
      [
        'Assigning blame to individual developers for bugs',
        'Adding unplanned scope mid-sprint without review',
        'Replacing automated tests with manual spreadsheets',
      ],
      'Retrospectives create continuous feedback loops on team execution.',
    ),
    q(
      'biz-finance',
      'Financial Modeling',
      'Why does Discounted Cash Flow (DCF) valuation discount future cash flows back to present value?',
      'Money today is worth more than future cash flows due to time value of money, inflation, and risk (WACC)',
      [
        'Accounting rules prohibit summing cash flows across years',
        'Future revenue is always taxed at 100%',
        'Excel formulas cannot add unadjusted numbers',
      ],
      'Discounting adjusts future cash flows for opportunity cost and risk.',
    ),
  ],
  'Core Engineering & IoT': [
    q(
      'eng-interrupt',
      'Embedded Systems',
      'Why should Interrupt Service Routines (ISRs) on microcontrollers stay short and avoid blocking delays?',
      'Long ISRs block higher/equal priority interrupts, drop sensor events, and risk watchdog resets',
      [
        'C compilers forbid setting boolean flags inside ISRs',
        'ISRs run at lower privilege than HTTP clients',
        'Delays inside ISRs increase clock speed permanently',
      ],
      'Defer heavy work from ISRs to main loops or RTOS tasks via flags/queues.',
    ),
    q(
      'eng-i2c-spi',
      'Hardware Buses',
      'How does SPI typically differ from I2C when connecting sensors to a microcontroller?',
      'SPI uses separate MOSI/MISO/SCK/CS lines for higher full-duplex speed; I2C uses 2 addressed lines (SDA/SCL) for simpler multi-device wiring',
      [
        'I2C requires 8 dedicated data wires per sensor',
        'SPI only operates wirelessly over Bluetooth',
        'I2C cannot share a bus across multiple slave addresses',
      ],
      'Choosing SPI vs I2C balances pin count against throughput requirements.',
    ),
    q(
      'eng-cad',
      'CAD & Design',
      'Why do engineers apply parametric constraints and tolerances in CAD assemblies?',
      'So manufacturing clearances hold and geometry updates cleanly when a driving dimension changes',
      [
        'To erase material properties from BOM exports',
        'Because CNC machines only read PDF text',
        'To disable collision checking between moving parts',
      ],
      'Parametric constraints + GD&T tolerances ensure manufacturable designs.',
    ),
    q(
      'eng-debounce',
      'Signals & I/O',
      'Why do mechanical push-buttons connected to GPIO pins require hardware or software debouncing?',
      'Physical contacts bounce rapidly on press, causing multiple false edge triggers unless filtered',
      [
        'To convert AC mains voltage into 24V DC',
        'Because GPIO pins lose pull-up resistors after one read',
        'To speed up Wi-Fi packet transmission',
      ],
      'Debouncing filters transient mechanical chatter into a clean single transition.',
    ),
  ],
  'Soft & Professional Skills': [
    q(
      'soft-align',
      'Collaboration',
      'When joining an engineering or product team with ambiguous requirements, what demonstrates strong professional communication?',
      'Clarifying acceptance criteria early, summarizing decisions in writing, and surfacing blockers proactively',
      [
        'Waiting silently until the deadline before asking clarifying questions',
        'Making breaking API assumptions without telling consumers',
        'Avoiding written specs to keep plans informal',
      ],
      'Written alignment prevents wasted rework and builds cross-functional trust.',
    ),
    q(
      'soft-review',
      'Feedback & Mentoring',
      'What characterizes constructive feedback during peer or design reviews?',
      'Focusing objectively on code/design clarity, edge cases, and shared goals rather than personal critique',
      [
        'Approving everything blindly without reading',
        'Leaving vague comments like "this is bad" without rationale',
        'Rewriting teammates’ work secretly overnight',
      ],
      'Actionable, respectful feedback elevates both team velocity and quality.',
    ),
    q(
      'soft-conflict',
      'Decision Making',
      'When two teammates disagree on an architectural approach, what resolves the impasse constructively?',
      'Comparing concrete trade-offs against user/system requirements (e.g., an ADR) and time-boxing a spike if needed',
      [
        'Escalating emotionally before listing pros and cons',
        'Building both incompatible implementations permanently',
        'Deferring every technical choice indefinitely',
      ],
      'Evidence-based trade-offs turn disagreements into shared engineering judgment.',
    ),
    q(
      'soft-postmortem',
      'Ownership',
      'Why do high-performing teams run blameless postmortems after production incidents?',
      'To uncover systemic gaps in monitoring, tests, or safeguards so the same failure class cannot recur',
      [
        'To assign individual punishment and hide root causes',
        'To avoid writing automated regression tests',
        'To delete application audit logs',
      ],
      'Blameless analysis encourages transparency and durable engineering fixes.',
    ),
  ],
};

/** General engineering fallback pool ensuring every skill hits QUIZ_QUESTIONS_PER_ATTEMPT. */
const GENERAL_ENGINEERING_BANK: QuizBankQuestion[] = [
  q(
    'gen-repro',
    'Debugging',
    'When troubleshooting an unexpected failure in an unfamiliar system, what is the most reliable first step?',
    'Reproduce the issue consistently with minimal inputs while inspecting logs, error codes, and recent diffs',
    [
      'Rewrite the entire module blindly before observing errors',
      'Suppress exceptions so alerts stop firing',
      'Clear production database tables to test on empty state',
    ],
    'Minimal reproduction plus telemetry pinpoints root causes quickly.',
  ),
  q(
    'gen-evidence',
    'Skill Evidence',
    'What strengthens confidence in a technical skill claim most effectively for industry partners?',
    'Verifiable artifacts—reproducible repositories, automated tests, project outcomes, or proctored assessments',
    [
      'Listing buzzwords repeatedly without project context',
      'Private screenshots with no verifiable link or outcome',
      'Copying starter boilerplates without documenting your contribution',
    ],
    'Demonstrated work backed by assessments builds recruiter trust.',
  ),
  q(
    'gen-docs',
    'Documentation',
    'Why do maintainable projects document setup commands, environment variables, and architecture decisions?',
    'Onboarding new contributors cleanly and preventing hidden tribal knowledge bottlenecks',
    [
      'Because compilers parse README.md to optimize builds',
      'To increase repository file count artificially',
      'Documentation replaces automated regression testing',
    ],
    'Clear documentation accelerates collaboration and operational safety.',
  ),
  q(
    'gen-tradeoff',
    'System Quality',
    'Why should input validation and error boundaries live near system entry points?',
    'Rejecting malformed data early prevents silent corruption and simplifies internal module logic',
    [
      'Validation slows CPU execution to a halt if placed at entry points',
      'Internal database triggers do not support constraints',
      'Browser devtools disables validation inside forms',
    ],
    'Validating at trust boundaries keeps downstream code clean and safe.',
  ),
];

function shuffleQuestionOptions(item: QuizBankQuestion): QuizBankQuestion {
  const indexed = item.options.map((text, idx) => ({
    text,
    isCorrect: idx === item.correctIndex,
  }));
  const permuted = cryptoShuffle(indexed);
  return {
    ...item,
    options: permuted.map((p) => p.text),
    correctIndex: permuted.findIndex((p) => p.isCorrect),
  };
}

/**
 * Selects a randomized, skill-relevant set of questions and shuffles every option
 * using crypto.randomInt so answers cannot be memorized across attempts.
 */
export function buildProctoredQuizAttempt(skill: {
  name: string;
  category: string;
  skill_group?: string | null;
  description?: string;
}): QuizBankQuestion[] {
  const lower = skill.name.trim().toLowerCase();
  const group = skill.skill_group?.trim() || (skill.category === 'soft' ? 'Soft & Professional Skills' : 'Core CS & Systems');

  const pool: QuizBankQuestion[] = [];
  const seenIds = new Set<string>();

  const pushUnique = (list: QuizBankQuestion[]) => {
    for (const item of cryptoShuffle(list)) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        pool.push(item);
      }
    }
  };

  for (const entry of SKILL_SPECIFIC_BANKS) {
    if (entry.match(lower)) {
      pushUnique(entry.questions);
    }
  }

  if (GROUP_FALLBACK_BANKS[group]) {
    pushUnique(GROUP_FALLBACK_BANKS[group]);
  }

  // Pull from closely related CS group pools when needed to hit 6 questions
  if (pool.length < QUIZ_QUESTIONS_PER_ATTEMPT) {
    if (skill.category === 'soft') {
      pushUnique(GROUP_FALLBACK_BANKS['Soft & Professional Skills'] ?? []);
    } else {
      pushUnique(GROUP_FALLBACK_BANKS['Core CS & Systems'] ?? []);
      pushUnique(GROUP_FALLBACK_BANKS['Programming Languages'] ?? []);
    }
  }

  pushUnique(GENERAL_ENGINEERING_BANK);

  return pool.slice(0, QUIZ_QUESTIONS_PER_ATTEMPT).map(shuffleQuestionOptions);
}

/** Internal test helper to resolve expected answer text for a prompt during E2E tests. */
export function findQuizAnswerTextByPrompt(prompt: string): string | null {
  for (const bank of SKILL_SPECIFIC_BANKS) {
    const hit = bank.questions.find((item) => item.prompt === prompt);
    if (hit) return hit.options[hit.correctIndex];
  }
  for (const list of Object.values(GROUP_FALLBACK_BANKS)) {
    const hit = list.find((item) => item.prompt === prompt);
    if (hit) return hit.options[hit.correctIndex];
  }
  const gen = GENERAL_ENGINEERING_BANK.find((item) => item.prompt === prompt);
  return gen ? gen.options[gen.correctIndex] : null;
}
