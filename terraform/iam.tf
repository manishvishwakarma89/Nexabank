# GitHub Actions OIDC deployer role for EKS
# Grants the GitHub OIDC provider permission to assume this role so CI/CD
# (argocd-deploy, ci push-ecr) can authenticate to AWS without long-lived keys.

data "aws_iam_policy_document" "gha_assume" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = ["arn:aws:iam::183631313725:oidc-provider/token.actions.githubusercontent.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringLike"
      variable = "token.actions.githubusercontent.com:sub"
      values = [
        "repo:manishvishwakarma89/Nexabank:ref:refs/heads/main",
        "repo:manishvishwakarma89/Nexabank:ref:refs/heads/cicd",
      ]
    }
  }
}

resource "aws_iam_role" "gha_eks_deployer" {
  name               = "nexabank-gha-eks-deployer"
  assume_role_policy = data.aws_iam_policy_document.gha_assume.json
}

resource "aws_iam_role_policy" "eks_describe" {
  name   = "eks-describe"
  role   = aws_iam_role.gha_eks_deployer.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["eks:DescribeCluster"]
      Resource = "arn:aws:eks:us-west-2:183631313725:cluster/nexabank-eks-cluster"
    }]
  })
}

# Note: cluster access for this role (aws_eks_access_entry / access policy
# association) requires the AWS provider >= 5. This module pins ~> 4.0, so
# grant cluster access separately via the EKS API or the aws-auth ConfigMap
# once the role exists.
