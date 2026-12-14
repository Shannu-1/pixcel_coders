// We'll define the "shape" of our content
interface ContentBlock {
    type: 'paragraph' | 'heading' | 'image' | 'code' | 'insight';
    content: string;
  }
  
  export interface Chapter {
    id: string; // e.g., 'introduction'
    title: string; // e.g., '1. Introduction'
    content: ContentBlock[];
  }
  
  export interface Module {
    id: string; // e.g., 'data-structures'
    title: string;
    chapters: Chapter[];
  }
  
  // We'll store all modules in a Map for easy lookup
  export const moduleData: Map<string, Module> = new Map([
    // Note: We are NOT adding 'data-structures' here
    // because you said it's a special case that links to /problems.
    [
      'algorithms',
      {
        id: 'algorithms',
        title: 'Algorithms',
        chapters: [
          {
            id: 'intro-to-algorithms',
            title: '1. Intro to Algorithms',
            content: [
              { type: 'heading', content: 'What is an Algorithm?' },
              { type: 'paragraph', content: 'An algorithm is a step-by-step procedure or set of rules to be followed in calculations or other problem-solving operations, especially by a computer. Efficiency is key, and we often measure it using Big O notation.' },
              { type: 'insight', content: 'The efficiency of an algorithm is not measured in seconds, but in how its runtime or memory usage grows as the input size (n) increases.' },
            ],
          },
          {
            id: 'sorting',
            title: '2. Sorting Algorithms',
            content: [
              { type: 'heading', content: 'Bubble Sort' },
              { type: 'paragraph', content: 'Bubble Sort is the simplest sorting algorithm that works by repeatedly swapping the adjacent elements if they are in the wrong order. It\'s highly inefficient for large datasets.' },
              { 
                type: 'code', 
                content:
  `def bubble_sort(arr):
      n = len(arr)
      for i in range(n):
          # Flag to optimize
          swapped = False
          for j in range(0, n - i - 1):
              if arr[j] > arr[j + 1]:
                  arr[j], arr[j + 1] = arr[j + 1], arr[j]
                  swapped = True
          if not swapped:
              break # Array is already sorted
  `
              },
              { type: 'heading', content: 'Merge Sort' },
              { type: 'paragraph', content: 'Merge Sort is a "Divide and Conquer" algorithm. It divides the input array into two halves, calls itself for the two halves, and then merges the two sorted halves. It has a time complexity of O(n log n).' },
            ],
          },
        ],
      },
    ],
    [
      'dbms',
      {
        id: 'dbms',
        title: 'DBMS',
        chapters: [
          {
            id: 'intro-to-dbms',
            title: '1. What is a Database?',
            content: [
              { type: 'heading', content: 'Introduction to DBMS' },
              { type: 'paragraph', content: 'A Database Management System (DBMS) is software for creating and managing databases. The DBMS provides users and programmers with a systematic way to create, retrieve, update and manage data.' },
              { type: 'heading', content: 'SQL vs. NoSQL' },
              { type: 'paragraph', content: 'Databases are broadly categorized into two types: <strong>SQL (Relational)</strong> and <strong>NoSQL (Non-Relational)</strong>.' },
              { type: 'paragraph', content: '• <strong>SQL</strong> databases (like MySQL, PostgreSQL) are table-based. They use a strict schema and are excellent for complex queries and ensuring data integrity (ACID properties).' },
              { type: 'paragraph', content: '• <strong>NoSQL</strong> databases (like MongoDB, Firestore) are document, key-value, or graph-based. They are flexible, schema-less, and scale horizontally, making them great for large, unstructured datasets.' },
            ],
          },
          {
            id: 'sql-basics',
            title: '2. SQL Basics: SELECT',
            content: [
              { type: 'heading', content: 'The SELECT Statement' },
              { type: 'paragraph', content: 'The <code>SELECT</code> statement is used to fetch data from a database. You can select one or more columns from a table.' },
              {
                type: 'code',
                content:
  `-- Select all columns from the 'users' table
  SELECT * FROM users;
  
  -- Select only the 'name' and 'email' columns
  SELECT name, email FROM users;
  
  -- Select users who are over 21
  SELECT * FROM users
  WHERE age > 21;`
              },
            ],
          },
        ],
      },
    ],
    [
      'system-design',
      {
        id: 'system-design',
        title: 'System Design',
        chapters: [
          {
            id: 'intro-to-system-design',
            title: '1. Key Concepts',
            content: [
              { type: 'heading', content: 'What is System Design?' },
              { type: 'paragraph', content: 'System design is the process of defining the architecture, components, modules, interfaces, and data for a system to satisfy specified requirements. It\'s about making high-level decisions for a scalable and reliable application.' },
              { type: 'heading', content: 'Scaling: Vertical vs. Horizontal' },
              { type: 'paragraph', content: 'When a system\'s load increases, you have two main ways to scale:' },
              { type: 'paragraph', content: '1. <strong>Vertical Scaling (Scaling Up):</strong> Adding more resources (CPU, RAM, DISK) to a single server. This is easy but has a hard limit and creates a single point of failure.' },
              { type: 'paragraph', content: '2. <strong>Horizontal Scaling (Scaling Out):</strong> Adding more servers to your system and distributing the load among them. This is the foundation of modern, large-scale applications like Google or Netflix.' },
              {
                type: 'image',
                content: 'https://placehold.co/600x300/171E2B/FFFFFF?text=Vertical+Scaling+(1+Big+Server)+vs+Horizontal+(Many+Small+Servers)'
              },
              { type: 'insight', content: 'Horizontal scaling is almost always preferred for large applications as it is more resilient (no single point of failure) and has a virtually unlimited ceiling for growth.' },
            ],
          },
          {
            id: 'load-balancers',
            title: '2. Load Balancers',
            content: [
              { type: 'heading', content: 'What is a Load Balancer?' },
              { type: 'paragraph', content: 'A load balancer acts as a "traffic cop" that sits in front of your application servers. It receives incoming network traffic and distributes it across multiple backend servers, ensuring no single server becomes a bottleneck.' },
            ],
          },
        ],
      },
    ],
    // ... (You can add 'frontend-masters', 'logic-puzzles', etc. here in the future)
  ]);