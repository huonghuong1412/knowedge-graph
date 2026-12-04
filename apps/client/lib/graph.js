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

export function createGraph(container, selectNote) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const graph = cytoscape({
    container, style: styles, minZoom: 0.15, maxZoom: 3,
    selectionType: 'single', boxSelectionEnabled: false
  })
  graph.on('tap', 'node', event => selectNote(event.target.id()))
  graph.on('tap', event => { if (event.target === graph) selectNote(null) })
  new ResizeObserver(() => graph.resize()).observe(container)

  function fit() {
    const elements = graph.elements(':visible')
    if (!elements.length) return
    graph.fit(elements, Math.min(110, container.clientWidth * 0.12))
    if (graph.zoom() > 1.35) {
      graph.zoom(1.35)
      graph.center(elements)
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
        const layout = notes.every(note => note.position) ? { name: 'preset' } : {
          name: links.length && notes.length <= 150 ? 'cose' : 'grid',
          animate: false, randomize: false, nodeRepulsion: () => 11000,
          idealEdgeLength: () => 145, componentSpacing: 125, avoidOverlapPadding: 28
        }
        graph.layout({ ...layout, fit: false }).run()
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
        if (motion.matches) graph.center(selected)
        else graph.stop(true).animate({ center: { eles: selected } }, { duration: 380, easing: 'ease-out-cubic' })
      }
    },
    fit,
    zoom
  }
}
