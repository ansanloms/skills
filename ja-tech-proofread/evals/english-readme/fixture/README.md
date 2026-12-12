# fastq

fastq is a small library for running background jobs in Node.js. It keeps the API small, and it does not depend on any external service.

## Install

Run `npm install fastq` in your project. Node.js 20 or later is required.

## Usage

Create a queue with a worker function and push tasks to it. The worker is called once for each task, and up to `concurrency` tasks run at the same time.

```js
import fastq from "fastq";

const queue = fastq.promise(async (task) => task.id * 2, 4);
await queue.push({ id: 21 });
```

## Notes

The queue is held in memory. Tasks that are not finished when the process exits are lost, so use a persistent store if you need durability.
