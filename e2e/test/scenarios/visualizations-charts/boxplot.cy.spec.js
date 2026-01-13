const { H } = cy;
import { SAMPLE_DB_ID } from "e2e/support/cypress_data";
import { SAMPLE_DATABASE } from "e2e/support/cypress_sample_database";

const { ORDERS, ORDERS_ID, PRODUCTS } = SAMPLE_DATABASE;

// BoxPlot needs unaggregated data - raw rows with multiple values per category
// so the chart can calculate statistics (min, q1, median, q3, max)
const testQuery = {
  type: "query",
  database: SAMPLE_DB_ID,
  query: {
    "source-table": ORDERS_ID,
    fields: [
      ["field", ORDERS.TOTAL, null],
      ["field", PRODUCTS.CATEGORY, { "source-field": ORDERS.PRODUCT_ID }],
    ],
  },
};

const testVisualizationSettings = {
  "graph.dimensions": ["CATEGORY"],
  "graph.metrics": ["TOTAL"],
};

describe("scenarios > visualizations > boxplot", () => {
  beforeEach(() => {
    H.restore();
    cy.signInAsNormalUser();
  });

  it("should render boxplot with categories and respond to display settings", () => {
    H.visitQuestionAdhoc({
      dataset_query: testQuery,
      display: "boxplot",
      visualization_settings: testVisualizationSettings,
    });

    // Verify basic rendering - boxes and category labels
    H.BoxPlot.getBoxes().should("have.length", 4);
    H.echartsContainer().within(() => {
      cy.findByText("Doohickey").should("exist");
      cy.findByText("Gadget").should("exist");
      cy.findByText("Gizmo").should("exist");
      cy.findByText("Widget").should("exist");
    });

    // By default: Tukey whiskers, outliers shown, mean shown
    H.BoxPlot.getPoints().should("exist");
    H.BoxPlot.getMeanMarkers().should("have.length", 4);

    // Open settings and change whisker type to Min/Max
    H.openVizSettingsSidebar();
    H.leftSidebar().within(() => {
      cy.findByText("Display").click();
      cy.findByText("Whiskers").should("exist");
      cy.findByLabelText("Whiskers").click();
    });
    H.popover().findByText("Min/Max").click();

    // With Min/Max whiskers, there should be no outliers
    H.BoxPlot.getPoints().should("not.exist");

    // Change points mode to show all points
    H.leftSidebar().within(() => {
      cy.findByLabelText("Show points").click();
    });
    H.popover().findByText("All").click();
    H.BoxPlot.getPoints().should("exist");

    // Hide points entirely
    H.leftSidebar().within(() => {
      cy.findByLabelText("Show points").click();
    });
    H.popover().findByText("None").click();
    H.BoxPlot.getPoints().should("not.exist");

    // Toggle mean off
    H.leftSidebar().within(() => {
      cy.findByLabelText("Show mean").click();
    });
    H.BoxPlot.getMeanMarkers().should("not.exist");

    // Toggle mean back on
    H.leftSidebar().within(() => {
      cy.findByLabelText("Show mean").click();
    });
    H.BoxPlot.getMeanMarkers().should("have.length", 4);
  });

  it("should show and configure data labels", () => {
    H.visitQuestionAdhoc({
      dataset_query: testQuery,
      display: "boxplot",
      visualization_settings: testVisualizationSettings,
    });

    // No labels by default
    // TODO: swap with actual median value
    H.echartsContainer().findByText("99").should("not.exist");

    H.openVizSettingsSidebar();
    H.leftSidebar().within(() => {
      cy.findByText("Display").click();
      cy.findByLabelText("Show values on data points").click();
    });

    // After enabling, "Values to show" option appears
    H.leftSidebar().within(() => {
      cy.findByText("Values to show").should("exist");
      // Default is median only
      cy.findByLabelText("Values to show").click();
    });
    H.popover().within(() => {
      cy.findByText("Median only").should("exist");
      cy.findByText("All").should("exist");
      cy.findByText("All").click();
    });

    // TODO: verify actual label values appear
    // H.echartsContainer().findByText("99").should("exist");

    // Test label formatting - switch to compact
    H.leftSidebar().within(() => {
      cy.findByLabelText("Label formatting").click();
    });
    H.popover().findByText("Compact").click();

    // Toggle hide overlapping labels
    H.leftSidebar().within(() => {
      cy.findByLabelText("Hide overlapping labels").click();
    });
  });

  it("should display tooltips on hover", () => {
    H.visitQuestionAdhoc({
      dataset_query: testQuery,
      display: "boxplot",
      visualization_settings: testVisualizationSettings,
    });

    // Hover over a box element
    H.BoxPlot.getBoxes().first().trigger("mousemove");
    H.assertEChartsTooltip({ header: "Doohickey" });

    // Hover over an outlier point
    H.BoxPlot.getPoints().first().trigger("mousemove", { force: true });
    // Tooltip should show the value
    H.echartsTooltip().should("exist");

    // Hover over mean marker
    H.BoxPlot.getMeanMarkers().first().trigger("mousemove", { force: true });
    H.echartsTooltip().should("exist");
  });

  it("should support axis customization", () => {
    H.visitQuestionAdhoc({
      dataset_query: testQuery,
      display: "boxplot",
      visualization_settings: testVisualizationSettings,
    });

    H.openVizSettingsSidebar();
    H.leftSidebar().findByText("Axes").click();

    // Add y-axis label
    H.leftSidebar().within(() => {
      cy.findByLabelText("Y-axis label").type("Order Total");
    });
    H.echartsContainer().findByText("Order Total").should("exist");

    // Add x-axis label
    H.leftSidebar().within(() => {
      cy.findByLabelText("X-axis label").type("Product Category");
    });
    H.echartsContainer().findByText("Product Category").should("exist");

    // Unpin y-axis from zero (auto range)
    H.leftSidebar().within(() => {
      cy.findByLabelText("Auto y-axis range").click();
    });
    // When unpinned from zero, 0 should not appear as a tick
    H.echartsContainer().findByText("0").should("not.exist");
  });

  it("should display goal line when configured", () => {
    H.visitQuestionAdhoc({
      dataset_query: testQuery,
      display: "boxplot",
      visualization_settings: {
        ...testVisualizationSettings,
        "graph.show_goal": true,
        "graph.goal_value": 100,
        "graph.goal_label": "Target",
      },
    });

    H.echartsContainer().findByText("Target").should("exist");
    H.goalLine().should("exist");
  });

  it("should handle single category", () => {
    H.visitQuestionAdhoc({
      dataset_query: {
        type: "query",
        database: SAMPLE_DB_ID,
        query: {
          "source-table": ORDERS_ID,
          fields: [
            ["field", ORDERS.TOTAL, null],
            ["field", PRODUCTS.CATEGORY, { "source-field": ORDERS.PRODUCT_ID }],
          ],
          filter: [
            "=",
            ["field", PRODUCTS.CATEGORY, { "source-field": ORDERS.PRODUCT_ID }],
            "Gadget",
          ],
        },
      },
      display: "boxplot",
      visualization_settings: testVisualizationSettings,
    });

    H.BoxPlot.getBoxes().should("have.length", 1);
    H.echartsContainer().findByText("Gadget").should("exist");
  });

  it("should render in dashboard and support drill-through", () => {
    H.createQuestionAndDashboard({
      questionDetails: {
        name: "BoxPlot Dashboard Test",
        query: testQuery.query,
        display: "boxplot",
        visualization_settings: testVisualizationSettings,
      },
    }).then(({ body: dashcard }) => {
      H.visitDashboard(dashcard.dashboard_id);
    });

    // Verify boxplot renders in dashboard context
    H.BoxPlot.getBoxes(0).should("have.length", 4);
    H.BoxPlot.getMeanMarkers(0).should("have.length", 4);

    // Click on a box to trigger drill-through
    H.BoxPlot.getBoxes(0).first().click();

    // Popover should show drill options with median value
    H.popover().within(() => {
      cy.findByText("See these Orders").should("exist");
      cy.findByText("=").should("exist");
    });

    // Click "See these Orders" to drill down
    H.popover().findByText("See these Orders").click();

    // Should navigate to filtered table view with dimension filter applied
    cy.findByTestId("filter-pill").should("contain", "Category");
    cy.findByTestId("filter-pill").should("contain", "Doohickey");

    // Verify we're viewing a table with results
    cy.findByTestId("TableInteractive-root").should("exist");
  });

  it("should drill from outlier points", () => {
    H.createQuestionAndDashboard({
      questionDetails: {
        name: "BoxPlot Outlier Drill Test",
        query: testQuery.query,
        display: "boxplot",
        visualization_settings: testVisualizationSettings,
      },
    }).then(({ body: dashcard }) => {
      H.visitDashboard(dashcard.dashboard_id);
    });

    H.BoxPlot.getBoxes(0).should("have.length", 4);

    // Click on an outlier point
    H.BoxPlot.getPoints(0).first().click({ force: true });

    // Should show drill options
    H.popover().within(() => {
      cy.findByText("See these Orders").should("exist");
    });

    H.popover().findByText("See these Orders").click();

    // Should filter to specific category and show table
    cy.findByTestId("filter-pill").should("contain", "Category");
    cy.findByTestId("TableInteractive-root").should("exist");
  });

  it("should drill from mean markers", () => {
    H.createQuestionAndDashboard({
      questionDetails: {
        name: "BoxPlot Mean Drill Test",
        query: testQuery.query,
        display: "boxplot",
        visualization_settings: testVisualizationSettings,
      },
    }).then(({ body: dashcard }) => {
      H.visitDashboard(dashcard.dashboard_id);
    });

    H.BoxPlot.getMeanMarkers(0).should("have.length", 4);

    // Click on a mean marker
    H.BoxPlot.getMeanMarkers(0).first().click({ force: true });

    // Should show drill options
    H.popover().within(() => {
      cy.findByText("See these Orders").should("exist");
    });

    H.popover().findByText("See these Orders").click();

    // Should filter to specific category and show table
    cy.findByTestId("filter-pill").should("contain", "Category");
    cy.findByTestId("TableInteractive-root").should("exist");
  });
});
