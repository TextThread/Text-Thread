# Text Thread

The advent of new techniques for automatic theme detection has vastly improved the interpretability of computationally generated themes. This improvement has significant implications for the workflows of qualitative researchers. Because these new techniques can generate themes with little to no input, they enable working with larger document collections.

At the same time, they reverse the traditional qualitative sensemaking process, in which researchers arrive at themes inductively after having read through their documents. In order to develop a better understanding of these techniques and their impact, as well as to facilitate the creation of new tools to help other qualitative researchers use the outputs of such tools more effectively, we perform automated theme discovery on a corpus derived from the No More Silence collection, a digital archive of documents related to the AIDS epidemic.

From this data, our own experience with corpus-based research, and informal conversations with other qualitative researchers, we develop a task abstraction for corpus exploration with computationally generated themes. We then introduce TextThread, an interactive visual analytics system designed to support those tasks. TextThread provides users with a series of linked views, allowing them to develop an understanding of how automatically generated themes intersect with their corpus, enabling them to identify exemplars and outliers, make comparisons between documents, and understand trends within documents.


## Running Text Thread

### Requirements
- [pnpm](https://pnpm.io/)
- [VS Code](https://code.visualstudio.com/)
- [Svelte](https://marketplace.visualstudio.com/items?itemName=svelte.svelte-vscode).


### Steps
1. Clone this repo
```
git clone git@github.com:TextThread/Text-Thread.git
```
2. Run Vite to build and run
```
pnpm build
pnpm vite
```
3. Open the browser to the correct port, by default it's 5173: http://localhost:5173.


## Video Example

![A video demonstrating the use of TextThread.](/public/images/video-example.mp4)

## Overview

The TextThread system consists of a dashboard comprised of multiple linked views (see Figure 1).

![An overview of the TextThread system with an active document selection. (1) Document Map: a topographic scatter plot with each point represented a document and each contour map representing a theme. (2) Document-level Theme Scores: aligned bar charts showing the theme scores for every document. (3) Document Selector: A list of all the documents that can be used filter or sort the corpus, includes small bar chart glyph representing the theme scores for an individual document. (4) Document Detail Pane: Reflects the title and theme scores of the actively selected or hovered over document. (5) Snippet-level Theme Scores: Aligned line charts showing the theme score for each snippet within the selected document. (6) Document Reader: A scanned PDF of selected document.](/public/images/TextThread_overview.png)

*Figure 1: An overview of the TextThread system with an active document selection.*

Following Shneiderman's "Visual Information-Seeking Mantra", we first provide an overview of the corpus through a scatter plot (view 1) and a set of bar charts (view 2), which each have marks representing every document. We then facilitate zooming and filtering through brushing on the bar charts and lasso selection on the scatter plot, as well as through a document selection pane (view 3), which provides filtering on theme score thresholds, keyword presence, and individual document selection. Finally, we provide details on demand through a document detail pane (view 4), which shows the theme score for any document hovered over in views 1 or 2. If the user actively selects a document, additional details appear in the form of a new pane displaying line charts of theme scores at the snippet level (view 5) and a PDF reader showing a scan of the original document (view 6). To reduce clutter, the latter two views are not visible until after a document has been selected (see Figure 2).

![The dashboard on startup without the document-level views.](/public/images/overview-startup.png)

*Figure 2: The dashboard on startup without the document-level views.*

## Dashboard Components

### Document Map: A value-shaded topographic scatter plot

The central figure and primary overview pane in our dashboard is a topographic scatter plot based on Zhang et al.'s work on exemplar detection. Each point in the plot represents an individual document. The points are positioned following the dimensionality reduction method from Cheng and Mueller's "Data Context Map", which seeks to encode positions based on data point similarity across attributes. As a result, documents that score similarly across the four themes are placed near each other.

We then layer colored contour maps representing the four themes on top of the scatter plot. The area of the map is determined by a threshold set by the user, which largely encompasses the points representing documents with scores above the given threshold for the theme represented by the contour (not all points are captured and some outside the threshold are included due to kernel-based smoothing). These contours are banded following the metaphor of a topographic map, with documents scoring higher on the theme located in darker bands. There are toggles for each theme, making it possible to reduce visual noise and to view one theme or the cross section of multiple themes (see Figure 4).

<table>
  <tr>
    <td><img src="/public/images/contour-default.png" alt="The contour map when first opened up."/></td>
    <td><img src="/public/images/contour-low-threshold.png" alt="The contour map with lowered threshold values."/></td>
  </tr>
</table>

*Figure 3: (Left) The contour map when first opened up. (Right) The contour map with lowered threshold values.*

Users can also select and highlight multiple documents using a lasso tool. The lasso tool is used by holding the Shift key and dragging the cursor (see Figure 5). These selections are also reflected in the bar charts of the *Document-level Theme Scores* component. Clicking on one of the document marks opens the detailed view for the document, showing the *Snippet-level Theme Scores* and *Document Reader* components.

<table>
  <tr>
    <td><img src="/public/images/contour-single-theme.png" alt="The contour map with a single theme selected and a low threshold."/></td>
    <td><img src="/public/images/contour-two-theme.png" alt="The contour map with two themes selected and a moderate threshold."/></td>
  </tr>
</table>

*Figure 4: (Left) The contour map with a single theme selected and a low threshold. (Right) The contour map with two themes selected and a moderate threshold.*

<table>
  <tr>
    <td><img src="/public/images/contour-lasso.png" alt="The lasso tool is used to select multiple documents."/></td>
    <td><img src="/public/images/contour-selected-group.png" alt="Some document marks are greyed out after the selection is made."/></td>
  </tr>
</table>

*Figure 5: (Left) The lasso tool is used to select multiple documents. (Right) Some document marks are greyed out after the selection is made.*

Based on interacting with the contour threshold, users can see which themes are most prevalent across the corpus and see which themes tend to overlap the most. Points in dark regions of the contour maps represent exemplars for that theme and points that fall outside of all the contours or are positioned away from other points represent outliers.

### Document-level Theme Scores: A small multiples bar chart

The second overview pane consists of multiple bar charts, each representing the theme scores every document in the corpus across one of the four themes (see Figure 6).

![The default bar charts for the Document-level Theme Scores component.](/public/images/bars-default.png)

*Figure 6: The default bar charts for the Document-level Theme Scores component.*

Each document is a vertical slice and hovering over one of the bars highlights all the bars for that specific document. The value of each bar ranges from 0 to 1. Selected documents are highlighted by de-emphasizing the other bars, facilitating pop-out. There is also the option to use a brush tool to brush from left to right to select a range of documents in the bar chart (Figure 7). Selections made in this pane are reflected in the *Document Map*.

<table>
  <tr>
    <td><img src="/public/images/bars-selected-group.png" alt="Some documents are selected and stand out more."/></td>
    <td><img src="/public/images/bars-brush.png" alt="The brush tool is used to make a selection of a range of documents."/></td>
  </tr>
</table>

*Figure 7: (Left) Some documents are selected and stand out more. (Right) The brush tool is used to make a selection of a range of documents.*

Clicking on the title of each theme allows the sorting of documents by the score of that theme (Figure 8).

![Documents are sorted by the theme "AIDs transmission facts" in descending order.](/public/images/bars-sort.png)

*Figure 8: Documents are sorted by the theme "AIDs transmission facts" in descending order.*

Like the first overview pane, this idiom facilitates showing which themes are most prevalent. Through its sort function it also allows for rapid identification of high scoring documents for each theme. The linked highlighting with the *Document Map* also allows for easy comparison of the theme scores for selected documents.

### Document Selector: A list view

The third component of the dashboard is the list of all available documents used for sorting and filter the corpus. Each document can be individually selected, creating a custom filter of only those documents. The list view also offers other filtering options through theme thresholds (above or below a certain value), as well as keyword search. There is also the option to sort by theme scores or by some reference document, which shows all documents that are most similar (based on Euclidian distance in the four dimensional theme space) to the chosen document first. All sorts in the list are reflected by the order of the documents in the *Document-level Theme Scores* component and vice versa. To the right of each item, there is a glyph consisting of a tiny bar chart showing themes for the given document (See Figure 9).

<table>
  <tr>
    <td><img src="/public/images/list-default.png" alt="The top of the default list view, bar charts are seen next to each document."/></td>
    <td><img src="/public/images/list-filter-sort.png" alt="The sorting by reference and filtering by both value and keyword are enabled."/></td>
  </tr>
</table>

*Figure 9: (Left) The top of the default list view, bar charts are seen next to each document. (Right) The sorting by reference and filtering by both value and keyword are enabled.*

The list view and in particular the ability sort by similarity to a selected document by allowing users to rapidly identify the most similar documents to a text of interest.

### Snippet-level Theme Scores: A small multiples line chart or single bar chart

This component is a vertical small multiples chart. When there are multiple snippets to a document, those charts are line charts where each line chart corresponds to a theme. The x-axis is the approximate location within the document (i.e. a larger value is later in the document), and the y-value is the score between 0-1. If hovered, a line appears and shows the value of each theme next to the title (Figure 10).

<table>
  <tr>
    <td><img src="/public/images/snippet-score-multiple.png" alt="The line charts showing the value of snippets throughout a document."/></td>
  </tr>
  <tr>
    <td><img src="/public/images/snippet-hover.png" alt="The same chart, now with a line where the mouse is hovered, fading far points and showing the value at the nearest point."/></td>
  </tr>
</table>

*Figure 10: (Left) The line charts showing the value of snippets throughout a document. (Right) The same chart, now with a line where the mouse is hovered, fading far points and showing the value at the nearest point.*

If there is only one snippet for a document, which may happen for a smaller document, instead of a line chart, the charts are bars, where the x-value is the score (Figure 11). There is no interaction in this version since all information is able to be displayed at once.

![The bar chart for each theme in the selected document.](/public/images/snippet-score-single.png)

*Figure 11: The bar chart for each theme in the selected document.*

### Document Reader: A PDF viewer

A large panel to read the PDF of the currently selected document in more detail. This is an unmodified PDF viewer library that allows for zooming, selecting text, printing, and downloading.

<table>
  <tr>
    <td><img src="/public/images/document-reader.png" alt="The document reader component to view PDFs."/></td>
    <td><img src="/public/images/document-reader-options.png" alt="Some of the options for the PDF to download, print, or view fullscreen."/></td>
  </tr>
</table>

*Figure 12: (Left) The document reader component to view PDFs. (Right) Some of the options for the PDF to download, print, or view fullscreen.*