import cytoscape from 'cytoscape'

const colors = ['#65e5d2', '#9b95ff', '#68baff', '#f0aadc', '#eac57c']

const styles = [
  { selector: 'node', style: {
    'width': 'data(size)', 'height': 'data(size)',
    'background-color': 'data(color)', 'border-color': 'data(color)',
    'border-width': 3, 'underlay-color': 'data(color)',
    'underlay-opacity': 0.18, 'underlay-padding': 10,
    'label': 'data(title)', 'color': '#edf3ff', 'font-size': 15,
    'font-family': 'system-ui, sans-serif', 'font-weight': 600,
    'text-valign': 'bottom', 'text-margin-y': 12, 'text-wrap': 'ellipsis',
    'text-max-width': 155, 'text-outline-color': '#0a1020', 'text-outline-width': 3
  } },
  { selector: 'edge', style: {
    'curve-style': 'bezier', 'width': 2, 'line-color': '#54719a',
    'target-arrow-shape': 'triangle', 'target-arrow-color': '#54719a',
    'label': 'data(label)', 'color': '#b9c8de', 'font-size': 11,
    'text-background-shape': 'roundrectangle', 'text-background-color': '#101a30',
    'text-background-opacity': 1, 'text-background-padding': 3,
    'text-wrap': 'ellipsis', 'text-max-width': 105
  } },
  { selector: 'node:selected', style: {
    'border-color': '#f4fffd', 'underlay-opacity': 0.43, 'underlay-padding': 14
  } },
  { selector: 'edge.connected', style: {
    'line-color': '#65e5d2', 'target-arrow-color': '#65e5d2', 'width': 2.5
  } },
  { selector: '.out-of-focus', style: { 'display': 'none' } }
]

function graphStyles() {
  if (document.documentElement.dataset.theme !== 'light') return styles
  return [
    ...styles,
    { selector: 'node', style: {
      'color': '#142c43', 'text-outline-color': '#eaf5fc'
    } },
    { selector: 'edge', style: {
      'line-color': '#65819e', 'target-arrow-color': '#65819e',
      'color': '#233e57', 'text-background-color': '#edf5fb'
    } },
    { selector: 'node:selected', style: { 'border-color': '#24536c' } },
    { selector: 'edge.connected', style: {
      'line-color': '#087568', 'target-arrow-color': '#087568'
    } }
  ]
}

export function createGraph(container, selectNote) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const graph = cytoscape({
    container, style: graphStyles(), minZoom: 0.05, maxZoom: 3,
    selectionType: 'single', boxSelectionEnabled: false
  })
  graph.on('tap', 'node', event => selectNote(event.target.id()))
  graph.on('tap', event => { if (event.target === graph) selectNote(null) })
  new ResizeObserver(() => fit()).observe(container)
  new MutationObserver(() => graph.style().fromJson(graphStyles()).update())
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

  function fit() {
    if (!container.clientWidth || !container.clientHeight) return
    graph.resize()
    const elements = graph.elements(':visible')
    if (!elements.length) return
    graph.stop(true).fit(elements, Math.min(110, container.clientWidth * 0.12))
    if (graph.zoom() > 1.35) {
      graph.zoom(1.35)
      graph.center(elements)
    }
  }

  function arrange(notes, links) {
    if (notes.every(note => note.position)) {
      graph.layout({ name: 'preset', fit: false }).run()
      return
    }

    graph.resize()
    const aspect = container.clientWidth / Math.max(1, container.clientHeight)
    const cols = Math.min(notes.length, Math.max(1, Math.ceil(Math.sqrt(notes.length * aspect))))
    const rows = Math.ceil(notes.length / cols)
    const grid = {
      name: 'grid', fit: false, animate: false, cols, rows, nodeDimensionsIncludeLabels: true,
      boundingBox: { x1: 0, y1: 0, w: cols * 205, h: rows * 125 },
      avoidOverlapPadding: 28
    }
    // Seed distinct positions before CoSE. A fixed grid box also works when the canvas was just hidden.
    graph.layout(grid).run()
    if (!links.length || notes.length > 150) return

    graph.layout({
      name: 'cose', fit: false, animate: false, randomize: false, nodeDimensionsIncludeLabels: true,
      nodeRepulsion: () => 11000, idealEdgeLength: () => 145, componentSpacing: 125
    }).run()
    const bounds = graph.nodes().map(node => node.boundingBox({ includeOverlays: false }))
    if (bounds.some((box, index) => bounds.slice(0, index).some(other =>
      box.x1 < other.x2 && box.x2 > other.x1 && box.y1 < other.y2 && box.y2 > other.y1
    ))) {
      graph.layout(grid).run()
    }
  }

  function zoom(factor) {
    const renderedPosition = { x: container.clientWidth / 2, y: container.clientHeight / 2 }
    const level = Math.max(graph.minZoom(), Math.min(graph.maxZoom(), graph.zoom() * factor))
    if (motion.matches) graph.zoom({ level, renderedPosition })
    else graph.stop(true).animate({ zoom: { level, renderedPosition } }, { duration: 260, easing: 'ease-out-cubic' })
  }

  return {
    draw(notes, links) {
      const degrees = new Map()
      for (const { source, target } of links) {
        degrees.set(source, (degrees.get(source) ?? 0) + 1)
        degrees.set(target, (degrees.get(target) ?? 0) + 1)
      }
      const nodes = notes.map(note => ({
        group: 'nodes',
        data: {
          id: note.id, title: note.title,
          size: 22 + Math.min(degrees.get(note.id) ?? 0, 10) * 4,
          color: colors[Array.from(note.id).reduce((sum, symbol) => sum + symbol.charCodeAt(0), 0) % colors.length]
        },
        ...(note.position ? { position: note.position } : {})
      }))
      const edges = links.map(link => ({ group: 'edges', data: link }))
      graph.batch(() => {
        graph.elements().remove()
        graph.add([...nodes, ...edges])
      })
      if (notes.length) {
        arrange(notes, links)
        fit()
      }
    },
    mark(id, focusId, center = false) {
      const selected = id ? graph.getElementById(id) : graph.collection()
      const focal = focusId ? graph.getElementById(focusId) : graph.collection()
      graph.batch(() => {
        graph.elements().removeClass('out-of-focus connected')
        graph.nodes(':selected').unselect()
        selected.select().connectedEdges().addClass('connected')
        if (focal.length) graph.elements().difference(focal.closedNeighborhood()).addClass('out-of-focus')
      })
      if (center && selected.length) {
        graph.resize()
        if (motion.matches) graph.center(selected)
        else graph.stop(true).animate({ center: { eles: selected } }, { duration: 380, easing: 'ease-out-cubic' })
      }
    },
    fit,
    zoom
  }
}
