const { H } = cy;
import { SAMPLE_DB_ID } from "e2e/support/cypress_data";
import { SAMPLE_DATABASE } from "e2e/support/cypress_sample_database";

const { ORDERS, ORDERS_ID } = SAMPLE_DATABASE;

const testQuery = {
  type: "query",
  database: SAMPLE_DB_ID,
  query: {
    "source-table": ORDERS_ID,
    aggregation: [["count"]],
    breakout: [
      ["field", ORDERS.CREATED_AT, { "temporal-unit": "year" }],
      [
        "field",
        ORDERS.TOTAL,
        { binning: { strategy: "num-bins", "num-bins": 50 } },
      ],
    ],
  },
};

describe("scenarios > visualizations > boxplot", () => {
  beforeEach(() => {
    H.restore();
    cy.signInAsNormalUser();
  });

  it("should render boxplot and update chart on display settings changes", () => {
    H.visitQuestionAdhoc({
      dataset_query: testQuery,
      display: "boxplot",
    });

    // 5 Boxes: 2022-2026
    H.BoxPlot.getBoxes().should("have.length", 5);

    // By default: Tukey whiskers, outliers shown, mean shown
    H.BoxPlot.getPoints().should("have.length", 1); // Only one outlier
    H.BoxPlot.getMeanMarkers().should("have.length", 5);

    // Open settings and change whisker type to Min/Max
    H.openVizSettingsSidebar();
    H.leftSidebar().within(() => {
      cy.findByText("Display").click();
      cy.findByText("Whiskers extend to").should("exist");
      cy.findByText("Min/Max").click();
    });

    // With Min/Max whiskers, there should be no outliers
    H.BoxPlot.getPoints().should("not.exist");

    // Change points mode to show all points
    H.leftSidebar().findByText("All points").click();
    H.BoxPlot.getPoints().should("have.length.at.least", 5);

    // Hide points entirely
    H.leftSidebar().findByText("None").click();
    H.BoxPlot.getPoints().should("not.exist");

    // Toggle mean off
    H.leftSidebar().findByText("Show mean").click();
    H.BoxPlot.getMeanMarkers().should("not.exist");

    // Toggle mean back on
    H.leftSidebar().findByText("Show mean").click();
    H.BoxPlot.getMeanMarkers().should("have.length", 5);
  });

  it("should show and configure data labels", () => {
    H.visitQuestionAdhoc({
      dataset_query: testQuery,
      display: "boxplot",
    });

    H.openVizSettingsSidebar();
    H.leftSidebar().within(() => {
      cy.findByText("Display").click();
      cy.findByText("Show values on data points").click();
    });

    // After enabling, "Values to display" option appears with segmented buttons
    H.leftSidebar().within(() => {
      cy.findByText("Values to display").should("exist");
      cy.findByRole("button", { name: "Median only" }).should("exist");
      cy.findByRole("button", { name: "All" }).click();
    });

    // Verify label value appears
    H.echartsContainer().findByText("412").should("exist");

    // Disable "Hide overlapping labels" to show more labels
    H.leftSidebar().findByText("Hide overlapping labels").click();
    H.echartsContainer().findByText("91.75").should("exist");

    // Test "Auto formatting" segmented button
    H.leftSidebar().within(() => {
      cy.findByText("Auto formatting").should("exist");
      cy.findByRole("button", { name: "Full" }).click();
    });
  });

  it.only("should display tooltips on hover", () => {
    H.visitQuestionAdhoc({
      dataset_query: testQuery,
      display: "boxplot",
    });

    // Hover over a box element
    H.BoxPlot.getBoxes().first().trigger("mousemove");
    H.echartsTooltip().should("exist");

    // Hover over mean marker
    H.BoxPlot.getMeanMarkers().first().trigger("mousemove", { force: true });
    H.echartsTooltip().should("exist");
  });

  it("should support axis customization", () => {
    H.visitQuestionAdhoc({
      dataset_query: testQuery,
      display: "boxplot",
    });

    H.openVizSettingsSidebar();
    H.leftSidebar().findByText("Axes").click();

    // Add y-axis label
    H.leftSidebar().within(() => {
      cy.findByPlaceholderText("Label").first().type("Count Label");
    });
    H.echartsContainer().findByText("Count Label").should("exist");

    // Add x-axis label
    H.leftSidebar().within(() => {
      cy.findAllByPlaceholderText("Label")
        .should("have.length", 2)
        .last()
        .type("Year Label");
    });
    H.echartsContainer().findByText("Year Label").should("exist");

    // Toggle auto y-axis range
    H.leftSidebar().findByText("Auto y-axis range").click();
  });

  it("should display goal line when configured", () => {
    H.visitQuestionAdhoc({
      dataset_query: testQuery,
      display: "boxplot",
      visualization_settings: {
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
          aggregation: [["count"]],
          breakout: [
            ["field", ORDERS.CREATED_AT, { "temporal-unit": "year" }],
            [
              "field",
              ORDERS.TOTAL,
              { binning: { strategy: "num-bins", "num-bins": 50 } },
            ],
          ],
          filter: [
            "=",
            ["field", ORDERS.CREATED_AT, { "temporal-unit": "year" }],
            "2024-01-01",
          ],
        },
      },
      display: "boxplot",
    });

    H.BoxPlot.getBoxes().should("have.length", 1);
    H.echartsContainer().findByText("2024").should("exist");
  });

  it("should render in dashboard and support drill-through", () => {
    H.createQuestionAndDashboard({
      questionDetails: {
        name: "BoxPlot Dashboard Test",
        query: testQuery.query,
        display: "boxplot",
      },
    }).then(({ body: dashcard }) => {
      H.visitDashboard(dashcard.dashboard_id);
    });

    // Verify boxplot renders in dashboard context (5 boxes: 2022-2026)
    H.BoxPlot.getBoxes(0).should("have.length", 5);
    H.BoxPlot.getMeanMarkers(0).should("have.length", 5);

    // Click on a box to trigger drill-through
    H.BoxPlot.getBoxes(0).first().click();

    // Popover should show drill options
    H.popover().within(() => {
      cy.findByText("See these Orders").should("exist");
    });

    // Click "See these Orders" to drill down
    H.popover().findByText("See these Orders").click();

    // Should navigate to filtered table view with dimension filter applied
    cy.findByTestId("filter-pill").should("contain", "Created At");

    // Verify we're viewing a table with results
    cy.findByTestId("TableInteractive-root").should("exist");
  });

  it("should drill from outlier points", () => {
    H.createQuestionAndDashboard({
      questionDetails: {
        name: "BoxPlot Outlier Drill Test",
        query: testQuery.query,
        display: "boxplot",
      },
    }).then(({ body: dashcard }) => {
      H.visitDashboard(dashcard.dashboard_id);
    });

    H.BoxPlot.getBoxes(0).should("have.length", 5);
    H.BoxPlot.getPoints(0).should("have.length", 1);

    // Click on an outlier point
    H.BoxPlot.getPoints(0).first().click({ force: true });

    // Should show drill options
    H.popover().within(() => {
      cy.findByText("See these Orders").should("exist");
    });

    H.popover().findByText("See these Orders").click();

    // Should filter to specific dimension and show table
    cy.findByTestId("filter-pill").should("contain", "Created At");
    cy.findByTestId("TableInteractive-root").should("exist");
  });

  it("should drill from mean markers", () => {
    H.createQuestionAndDashboard({
      questionDetails: {
        name: "BoxPlot Mean Drill Test",
        query: testQuery.query,
        display: "boxplot",
      },
    }).then(({ body: dashcard }) => {
      H.visitDashboard(dashcard.dashboard_id);
    });

    H.BoxPlot.getMeanMarkers(0).should("have.length", 5);

    // Click on a mean marker
    H.BoxPlot.getMeanMarkers(0).first().click({ force: true });

    // Should show drill options
    H.popover().within(() => {
      cy.findByText("See these Orders").should("exist");
    });

    H.popover().findByText("See these Orders").click();

    // Should filter to specific dimension and show table
    cy.findByTestId("filter-pill").should("contain", "Created At");
    cy.findByTestId("TableInteractive-root").should("exist");
  });
});
