---
title: "Chow-Liu Ordering for Long-Context Reasoning in Chain-of-Agents"
announcementTitle: "Paper titled 'Chow-Liu Ordering for Long-Context Reasoning in Chain-of-Agents' accepted for Oral at ICLR 2026 Workshop MemAgents"
description: "Why reading order matters in Chain-of-Agents, and how a query-rooted Chow-Liu tree helps workers connect evidence before compressing it."
publishDate: "3 Mar 2026"
draft: false
tags: ["research", "publication", "paper-notes", "long-context"]
paper:
  arxiv: "2603.09835v1"
  writtenDate: "06 Sep 2026"
  publishedUrl: "https://openreview.net/forum?id=krfs16Y8SA"
---

## Why order matters

When a document is too long for a single model call, **Chain-of-Agents (CoA)** splits it into chunks and processes them sequentially. Each worker reads one chunk together with the memory from the previous step and passes an updated memory to the next worker; after the final chunk, a manager produces the answer.

Because that memory has a fixed token budget, every update compresses what came before. A detail in an early chunk may look minor on its own and only become relevant alongside another passage much later in the document, after it has already been dropped. Reading the same chunks in a different sequence can therefore change the final answer.

Let $q$ be the query, $x_{1:N}=(x_1,\dots,x_N)$ the $N$ document chunks, and $\pi$ a permutation of their indices. Starting from empty memory, CoA updates

$$
M_k^\pi=\mathrm{Worker}(q,x_{\pi(k)},M_{k-1}^\pi),
\qquad M_0^\pi=\varnothing,
$$

for $k=1,\dots,N$. The manager then generates the answer:

$$
\hat{y}^\pi=\mathrm{Manager}(q,M_N^\pi).
$$

An ideal full-context model uses the answer distribution $P^\star(y\mid q,x_{1:N})$, while CoA relies on the evidence retained in $M_N^\pi$. We choose the reading order to bring mutually relevant chunks closer together before compression.

Document order follows the text as written regardless of the question. Query-similarity ranking scores each chunk independently, without modeling dependencies between passages.

## Approximating chunk dependencies with a Chow-Liu tree

Let $P$ denote the joint distribution of chunk variables $X_{1:N}=(X_1,\dots,X_N)$ conditional on $q$. For a spanning tree $T$ with edge set $E(T)$, let $P_T$ be a tree-structured approximation of $P$. With any node $u$ chosen as the root, it factorizes as

$$
P_T(x_{1:N}\mid q)
=P(x_u\mid q)
\prod_{i\ne u}P(x_i\mid x_{\operatorname{pa}_T(i)},q).
$$

Here $\operatorname{pa}_T(i)$ is the parent of node $i$ in the rooted tree, and the factors are marginals and conditionals of $P$. This restricts the dependency structure to $N-1$ edges.

The Chow-Liu result states that minimizing the Kullback-Leibler divergence $D_{\mathrm{KL}}(P\|P_T)$ over trees is equivalent to maximizing the sum of pairwise mutual informations under $P$:

$$
T^\star=\arg\max_{T\text{ tree}}
\sum_{(i,j)\in E(T)} I(X_i;X_j\mid q).
$$

## From embeddings to CL-order

In practice, we do not have enough observations to estimate mutual information reliably, so we embed each chunk with an encoder $\phi$ and use cosine similarity as a proxy for semantic relatedness:

$$
e_i=\phi(x_i),
\qquad
s_{ij}=\frac{e_i^\top e_j}{\|e_i\|\,\|e_j\|}.
$$

Treat each chunk as a node and connect every pair with weight $s_{ij}$. On this complete graph, compute the maximum spanning tree

$$
T^{\mathrm{sim}}=\arg\max_{T\text{ tree}}
\sum_{(i,j)\in E(T)}s_{ij}.
$$

The tree captures chunk-to-chunk relationships; the query determines the traversal's starting point. Embed the query with the same encoder, choose the chunk with the highest query cosine similarity as the root, and run breadth-first search (BFS):

$$
r(q)=\arg\max_i\mathrm{cos}(\phi(q),e_i),
\qquad
\pi=\mathrm{BFS}(T^{\mathrm{sim}},r(q)).
$$

The resulting sequence is CL-order.

### End-to-end procedure

1. Encode each chunk with $\phi$ to obtain its embedding.
2. Construct the complete chunk graph with cosine similarities $s_{ij}$ as edge weights.
3. Compute the maximum spanning tree $T^{\mathrm{sim}}$.
4. Embed the query and select the traversal root $r(q)$.
5. Run BFS from that root to obtain the reading order $\pi$.
6. Process chunks in this order through the CoA workers, starting from empty memory, then generate the answer from the final memory and query.

We keep the CoA worker-manager setup fixed and change only the input order. The Chow-Liu optimality result applies to mutual-information weights, not to the cosine-based BFS ordering.

<figure>

<chow-liu-animation>

![Chunk similarities define a spanning tree, and a query-rooted breadth-first traversal sets the reading order for the worker chain.](../../assets/papers/chow-liu-ordering.png)

</chow-liu-animation>

<figcaption>Figure 1. Overview of CoA with chunk order induced by a breadth-first traversal on the Chow&ndash;Liu dependency tree (CL&ndash;order). First, we build a complete graph on chunks, where each edge models mutual information between two chunks using an embedding-based inner-product proxy. The maximum-spanning tree over the chunk graph gives the Chow&ndash;Liu tree, which provides a second-order approximation of the global dependency structure between chunks. A breadth-first traversal on the Chow&ndash;Liu tree rooted at chunk most similar to query yields the CL&ndash;order.</figcaption>

</figure>

## Results

We evaluate CL-order on three long-context tasks from the HELMET setup: LongQA, LongQA-MC, and NarrativeQA, restricting NarrativeQA to contexts longer than 256K tokens. Workers process 8,000-token chunks with an 8,000-token memory budget. Our main experiments use text-embedding-3-large embeddings across three backbones: Qwen-3-14B (with a 4K-token thinking limit), GPT-4.1-mini, and GPT-4.1.

We compare three orderings: **Default** reads chunks in document order, **Dense** ranks them by similarity to the query, and **CL-order** uses our tree traversal. LongQA and NarrativeQA are scored with Ragas answer relevance, while LongQA-MC uses exact-match accuracy (EM); higher is better on all three benchmarks.

<figure class="paper-table-figure">
	<figcaption id="chow-liu-results-caption">Table 1. Performance on LongQA, LongQA-MC, and NarrativeQA. Best scores are in bold.</figcaption>
	<div class="paper-table-scroll" role="region" aria-label="Long-context benchmark results; scroll horizontally to compare all columns" tabindex="0">
	<table class="paper-results-table" aria-labelledby="chow-liu-results-caption">
		<thead>
			<tr>
				<th rowspan="2" scope="col">Model</th>
				<th colspan="3" scope="colgroup">LongQA <span class="paper-table-metric">(Ragas &uarr;)</span></th>
				<th colspan="3" scope="colgroup">LongQA-MC <span class="paper-table-metric">(EM &uarr;)</span></th>
				<th colspan="3" scope="colgroup">NarrativeQA <span class="paper-table-metric">(Ragas &uarr;)</span></th>
			</tr>
			<tr>
				<th scope="col">Default</th>
				<th scope="col">Dense</th>
				<th scope="col">CL-order</th>
				<th scope="col">Default</th>
				<th scope="col">Dense</th>
				<th scope="col">CL-order</th>
				<th scope="col">Default</th>
				<th scope="col">Dense</th>
				<th scope="col">CL-order</th>
			</tr>
		</thead>
		<tbody>
			<tr>
				<th scope="row">Qwen-3-14B</th>
				<td>41.43</td>
				<td>42.25</td>
				<td><strong>44.12</strong></td>
				<td>24.89</td>
				<td>26.20</td>
				<td><strong>30.26</strong></td>
				<td>35.72</td>
				<td>38.26</td>
				<td><strong>41.23</strong></td>
			</tr>
			<tr>
				<th scope="row">GPT-4.1-mini</th>
				<td>51.94</td>
				<td>47.96</td>
				<td><strong>54.35</strong></td>
				<td>65.22</td>
				<td>67.39</td>
				<td><strong>70.29</strong></td>
				<td>50.16</td>
				<td>50.81</td>
				<td><strong>52.39</strong></td>
			</tr>
			<tr>
				<th scope="row">GPT-4.1</th>
				<td>59.03</td>
				<td>58.56</td>
				<td><strong>60.68</strong></td>
				<td>82.84</td>
				<td>84.33</td>
				<td><strong>85.07</strong></td>
				<td>57.30</td>
				<td>55.93</td>
				<td><strong>58.08</strong></td>
			</tr>
		</tbody>
	</table>
	</div>
</figure>

CL-order achieves the best score across all nine model-benchmark pairs. Its largest margin over Dense comes on LongQA-MC with Qwen-3-14B, rising from 26.20 to 30.26 (+4.06 EM points). On LongQA, Dense falls below document order for both GPT-4.1-mini (47.96 vs. 51.94) and GPT-4.1 (58.56 vs. 59.03).

### Global tree vs. greedy traversal

We compare CL-order against greedy DFS on the complete chunk graph. Greedy DFS starts from the same query-relevant chunk and repeatedly moves to the most similar unvisited neighbor. CL-order instead selects a spanning tree using all pairwise scores before running BFS. On LongQA-MC, CL-order outperforms greedy DFS for all three models.

<figure class="paper-figure-compact">

![Exact-match accuracy on LongQA-MC for greedy DFS and CL-order across Qwen-3-14B, GPT-4.1-mini, and GPT-4.1.](../../assets/papers/chow-liu-traversal.svg)

<figcaption>Figure 2. Comparison of DFS on the complete chunk graph against BFS on the Chow&ndash;Liu tree. EM reported on LongQA-MC for the three models.</figcaption>

</figure>

### Qwen embedding ablation

With Qwen-3-Embedding-8B in place of text-embedding-3-large, CL-order continues to outperform both document order and query-similarity ranking on LongQA-MC across all three backbones.

<figure>

![LongQA-MC exact-match accuracy with Qwen-3-Embedding-8B for Default, Dense, and CL-order.](../../assets/papers/chow-liu-qwen-embedding-ablation.svg)

<figcaption>Figure 3. LongQA-MC exact-match accuracy with Qwen-3-Embedding-8B for the three chunk orderings.</figcaption>

</figure>

## Conclusion

We study dependency-aware chunk ordering for sequential multi-agent reasoning over long contexts. CL-order builds a Chow-Liu tree from embedding-based pairwise similarities and uses a query-rooted breadth-first traversal to derive the processing order, bringing related evidence closer in the memory-update sequence.

On LongQA-MC, CL-order yields relative EM gains of 10.68% over default document order and 6.89% over semantic ranking. Across the Ragas-based LongQA and NarrativeQA evaluations, the relative gains are 5.86% over document order and 6.01% over semantic ranking. These results show that modeling inter-chunk dependencies improves sequential long-context reasoning under bounded memory.
